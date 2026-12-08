/**
 * Pull live data from the AquaReport read-only API into the app.
 *
 *   AQUAREPORT_API_KEY=aq_live_... [AQUAREPORT_API_URL=https://...convex.site] \
 *     npx tsx scripts/import-aquareport.ts [--leads] [--dry]
 *
 * Read-only on AquaReport's side (GET only). Upserts leads into our `leads`
 * table, keyed by the AquaReport id so re-running never duplicates. Deals,
 * payments and agreements already have their own import path; this focuses on
 * the setter side (leads) that the call list needs. Pass --dry to fetch and
 * report counts without writing.
 */
import { closeDb, db, tx } from "../src/lib/db";

const BASE = (process.env.AQUAREPORT_API_URL || "https://groovy-basilisk-939.convex.site").replace(/\/$/, "");
const KEY = process.env.AQUAREPORT_API_KEY;
const DRY = process.argv.includes("--dry");

type ApiResp<T> = { ok: boolean; data: T; count?: number; error?: string };

async function get<T>(path: string): Promise<ApiResp<T>> {
  const res = await fetch(`${BASE}/api/v1/${path}`, { headers: { authorization: `Bearer ${KEY}` } });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await res.text().catch(() => "")}`.slice(0, 300));
  return (await res.json()) as ApiResp<T>;
}

const ms = (v: unknown): string | null => {
  if (v == null) return null;
  const n = typeof v === "number" ? v : Date.parse(String(v));
  return Number.isFinite(n) ? new Date(n).toISOString() : null;
};
const str = (v: unknown): string | null => (v == null || v === "" ? null : String(v));

// AquaReport lead stage → our stage enum (unknowns fall back to new_lead).
const STAGE: Record<string, string> = {
  new: "new_lead", attempt1: "attempt_1", attempt2: "attempt_2", attempt3: "attempt_3",
  callback: "call_back", call_back: "call_back", booked: "appt_scheduled", scheduled: "appt_scheduled",
  needs_new_time: "needs_new_time", tested: "tested", sold: "sold", installed: "installed",
  lost: "lost", dead: "lost", stale: "stale", follow_up: "follow_up",
};

async function importLeads() {
  const resp = await get<Record<string, unknown>[]>("leads?limit=5000");
  const list = Array.isArray(resp.data) ? resp.data : [];
  console.log(`fetched ${list.length} leads (API count: ${resp.count ?? "?"})`);
  if (DRY) { console.log("  --dry: not writing"); return; }

  const locBySlug = new Map(
    (await db().query(`select slug, id from locations`)).rows.map((r) => [r.slug as string, r.id as string]),
  );
  let added = 0, updated = 0;
  await tx("import:aquareport", async (c) => {
    for (const l of list) {
      const id = String(l.id ?? l._id ?? "");
      if (!id) continue;
      const name = (str(l.name) ?? [str(l.firstName), str(l.lastName)].filter(Boolean).join(" ")) || "Unknown";
      const phone = str(l.phone) ?? str(l.phoneNumber);
      const stageRaw = String(l.status ?? l.stage ?? "new").toLowerCase();
      const stage = STAGE[stageRaw] ?? "new_lead";
      const locSlug = String(l.location ?? l.market ?? "").toLowerCase().replace(/\s+/g, "-");
      const loc = locBySlug.get(locSlug) ?? null;
      const res = await c.query(
        `insert into leads (display_name, phone, email, address, city, state, zip, source, source_detail,
            is_list_import, stage, location_id, last_attempt_at, last_inbound_at, next_try_at, created_at, external_ids)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15, coalesce($16::timestamptz, now()), jsonb_build_object('aquareport',$17::text))
         on conflict ((external_ids->>'aquareport')) do update set
            display_name = excluded.display_name, phone = excluded.phone, email = excluded.email,
            address = excluded.address, stage = excluded.stage, last_attempt_at = excluded.last_attempt_at,
            last_inbound_at = excluded.last_inbound_at, next_try_at = excluded.next_try_at, updated_at = now()
         returning (xmax = 0) as inserted`,
        [
          name, phone, str(l.email), str(l.address) ?? str(l.address1), str(l.city), str(l.state), str(l.zip) ?? str(l.postalCode),
          String(l.source ?? "crm").toLowerCase(), str(l.sourceDetail) ?? str(l.campaign),
          Boolean(l.isListImport ?? l.imported ?? false), stage, loc,
          ms(l.lastAttemptAt ?? l.lastCallAt), ms(l.lastInboundAt), ms(l.nextTryAt), ms(l.createdAt ?? l.created), id,
        ],
      );
      if (res.rows[0]?.inserted) added++; else updated++;
    }
  });
  console.log(`  leads: ${added} added, ${updated} updated`);
}

async function main() {
  if (!KEY) throw new Error("Set AQUAREPORT_API_KEY (a full read-only key, not the marketing-only one).");
  // Confirm the key works and show what the company sees.
  const me = await get<{ company?: { name?: string }; counts?: Record<string, number> }>("me");
  console.log(`connected to AquaReport${me.data?.company?.name ? ` (${me.data.company.name})` : ""}`);

  await importLeads();

  // Other resources already have homes (deals/payments via the ledger import);
  // report their counts so you can see what's available to wire next.
  for (const r of ["contracts", "payments", "commissions", "installs", "appointments"]) {
    try {
      const resp = await get<unknown[]>(`${r}?limit=1`);
      console.log(`  ${r}: available${resp.count != null ? ` (~${resp.count})` : ""}`);
    } catch (e) {
      console.log(`  ${r}: ${(e as Error).message}`);
    }
  }
}

main().then(closeDb, async (e) => { console.error(String((e as Error).message ?? e)); await closeDb(); process.exit(1); });
