/** Leads, the call list and call logging — the database side of the setter cockpit. */
import { z } from "zod";
import { db, tx } from "../db";
import { buildCallList, reasonFor, CLOSED, type CallListLead } from "./call-list";

export interface LeadRow {
  id: string;
  name: string;
  phone: string | null;
  source: string;
  sourceDetail: string | null;
  address: string | null;
  stage: string;
  isListImport: boolean;
  createdAt: Date;
  lastAttemptAt: Date | null;
  lastInboundAt: Date | null;
  callBackAt: Date | null;
  nextTryAt: Date | null;
}

export interface CallListItem extends LeadRow {
  reason: string;
}

const d = (v: unknown): Date | null => (v ? new Date(v as string) : null);

function toRow(r: Record<string, unknown>): LeadRow {
  return {
    id: r.id as string,
    name: r.display_name as string,
    phone: (r.phone as string) ?? null,
    source: r.source as string,
    sourceDetail: (r.source_detail as string) ?? null,
    address: (r.address as string) ?? null,
    stage: r.stage as string,
    isListImport: r.is_list_import as boolean,
    createdAt: new Date(r.created_at as string),
    lastAttemptAt: d(r.last_attempt_at),
    lastInboundAt: d(r.last_inbound_at),
    callBackAt: d(r.call_back_at),
    nextTryAt: d(r.next_try_at),
  };
}

const COLS = `id, display_name, phone, source, source_detail, address, stage, is_list_import,
  created_at, last_attempt_at, last_inbound_at, call_back_at, next_try_at`;

/** The call list, ordered, plus the counts the header shows. */
export async function loadCallList(now = new Date()): Promise<{ now: CallListItem[]; later: number; booked: number; total: number }> {
  const { rows } = await db().query(`select ${COLS} from leads`);
  const all = rows.map(toRow);
  const r = buildCallList(all as (LeadRow & CallListLead)[], now);
  return {
    now: r.now.map((l) => ({ ...(l as LeadRow), reason: reasonFor(l as CallListLead, now) })),
    later: r.later,
    booked: r.booked,
    total: all.length,
  };
}

/** Every lead, newest first — for the Leads table. */
export async function loadLeads(limit = 500): Promise<LeadRow[]> {
  const { rows } = await db().query(`select ${COLS} from leads order by created_at desc limit $1`, [limit]);
  return rows.map(toRow);
}

export async function leadStageCounts(): Promise<Record<string, number>> {
  const { rows } = await db().query(`select stage, count(*)::int n from leads group by stage`);
  return Object.fromEntries(rows.map((r) => [r.stage as string, r.n as number]));
}

const LogCall = z.object({
  leadId: z.string().uuid(),
  direction: z.enum(["outbound", "inbound", "voicemail_in", "sms_in"]).default("outbound"),
  durationSeconds: z.number().int().min(0).default(0),
  outcome: z.enum(["no_answer", "left_vm", "bad_number", "not_interested", "call_back", "booked", "wrong_person", "other"]).nullable().optional(),
  note: z.string().max(2000).nullable().optional(),
  callBackAt: z.string().datetime().nullable().optional(),
  setterId: z.string().uuid().nullable().optional(),
});

/** How an outcome moves the lead's stage and when we next try it. */
function stageAfter(prev: string, outcome: string | null | undefined): { stage: string; nextTry: string | null } {
  const attempt = prev.startsWith("attempt_") ? Math.min(3, Number(prev.slice(8)) + 1) : 1;
  switch (outcome) {
    case "booked": return { stage: "appt_scheduled", nextTry: null };
    case "call_back": return { stage: "call_back", nextTry: null };
    case "not_interested": return { stage: "lost", nextTry: null };
    case "bad_number": return { stage: "lost", nextTry: null };
    default: return { stage: `attempt_${attempt}`, nextTry: `now() + interval '${attempt === 1 ? 2 : attempt === 2 ? 24 : 72} hours'` };
  }
}

/** Log a call against a lead and advance the lead. Returns nothing (the page reloads). */
export async function logCall(input: unknown, actor: string) {
  const c = LogCall.parse(input);
  return tx(actor, async (client) => {
    await client.query(
      `insert into calls (lead_id, setter_id, direction, origin, duration_seconds, outcome, note)
       values ($1,$2,$3,'app',$4,$5,$6)`,
      [c.leadId, c.setterId ?? null, c.direction, c.durationSeconds, c.outcome ?? null, c.note ?? null],
    );
    if (c.direction === "outbound") {
      const { stage, nextTry } = stageAfter((await current(client, c.leadId)) ?? "new_lead", c.outcome);
      await client.query(
        `update leads set stage = $2, last_attempt_at = now(),
           call_back_at = $3, next_try_at = ${nextTry ?? "null"}, updated_at = now()
         where id = $1`,
        [c.leadId, stage, c.callBackAt ?? null],
      );
    } else {
      await client.query(`update leads set last_inbound_at = now(), updated_at = now() where id = $1`, [c.leadId]);
    }
    return { ok: true };
  });
}

async function current(client: { query: (q: string, p: unknown[]) => Promise<{ rows: { stage: string }[] }> }, id: string) {
  const { rows } = await client.query(`select stage from leads where id = $1`, [id]);
  return rows[0]?.stage ?? null;
}

const NewLead = z.object({
  displayName: z.string().min(1),
  phone: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  source: z.string().default("manual"),
  sourceDetail: z.string().nullable().optional(),
  locationSlug: z.string().nullable().optional(),
});

export async function createLead(input: unknown, actor: string) {
  const l = NewLead.parse(input);
  return tx(actor, async (client) => {
    const loc = l.locationSlug
      ? (await client.query(`select id from locations where slug = $1`, [l.locationSlug])).rows[0]?.id ?? null
      : null;
    const { rows } = await client.query(
      `insert into leads (display_name, phone, address, source, source_detail, location_id)
       values ($1,$2,$3,$4,$5,$6) returning id`,
      [l.displayName, l.phone ?? null, l.address ?? null, l.source, l.sourceDetail ?? null, loc],
    );
    return { id: rows[0].id };
  });
}
