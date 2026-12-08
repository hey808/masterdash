/** Water reports: the water-quality report a rep leaves after the in-home test. */
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db, tx } from "../db";

export interface Reading {
  analyte: string;
  value: number;
  unit: string;
  guidelineValue: number | null;
  guidelineLabel: string | null;
  overGuideline: boolean;
  source: string;
}
export interface WaterReport {
  id: string;
  number: number;
  token: string;
  customerName: string | null;
  address: string | null;
  waterSource: string | null;
  utilityName: string | null;
  score: number | null;
  notes: string | null;
  recommendedSkus: string[];
  testedAt: Date;
  readings: Reading[];
}

/** A 0-100 ClearFlow Water Score from how far readings run over their guideline. */
export function scoreReadings(readings: { value: number; guidelineValue: number | null; overGuideline: boolean }[]): number {
  if (readings.length === 0) return 100;
  let penalty = 0;
  for (const r of readings) {
    if (!r.guidelineValue || r.guidelineValue <= 0) { if (r.overGuideline) penalty += 12; continue; }
    const ratio = r.value / r.guidelineValue;
    if (ratio > 1) penalty += Math.min(26, 10 + (ratio - 1) * 12);
    else if (ratio > 0.75) penalty += 4;
  }
  return Math.max(1, Math.round(100 - penalty));
}

const token = () => randomBytes(12).toString("base64url");

const ReadingIn = z.object({
  analyte: z.string().min(1),
  value: z.number(),
  unit: z.string().min(1),
  guidelineValue: z.number().nullable().optional(),
  guidelineLabel: z.string().nullable().optional(),
  source: z.enum(["in_home", "utility_ccr", "lab"]).default("in_home"),
});
const NewReport = z.object({
  leadId: z.string().uuid().nullable().optional(),
  customerName: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  waterSource: z.enum(["city", "well"]).nullable().optional(),
  utilityName: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  recommendedSkus: z.array(z.string()).default([]),
  readings: z.array(ReadingIn).default([]),
});

export async function createReport(input: unknown, actor: string, repId: string | null) {
  const r = NewReport.parse(input);
  const readings = r.readings.map((x) => ({
    ...x,
    guidelineValue: x.guidelineValue ?? null,
    guidelineLabel: x.guidelineLabel ?? null,
    overGuideline: x.guidelineValue != null && x.value > x.guidelineValue,
  }));
  const score = scoreReadings(readings);
  const tok = token();
  return tx(actor, async (client) => {
    const { rows } = await client.query(
      `insert into water_reports (token, lead_id, rep_id, customer_name, address, water_source, utility_name, score, notes, recommended_skus)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id, number`,
      [tok, r.leadId ?? null, repId, r.customerName ?? null, r.address ?? null, r.waterSource ?? null, r.utilityName ?? null, score, r.notes ?? null, r.recommendedSkus],
    );
    const id = rows[0].id as string;
    for (let i = 0; i < readings.length; i++) {
      const x = readings[i]!;
      await client.query(
        `insert into water_report_readings (water_report_id, analyte, value, unit, guideline_value, guideline_label, over_guideline, source, sort)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [id, x.analyte, x.value, x.unit, x.guidelineValue ?? null, x.guidelineLabel ?? null, x.overGuideline, x.source, i],
      );
    }
    if (r.leadId) await client.query(`update leads set stage = 'tested', updated_at = now() where id = $1 and stage not in ('sold','installed','lost')`, [r.leadId]);
    return { id, number: rows[0].number, token: tok };
  });
}

function toReport(r: Record<string, unknown>, readings: Record<string, unknown>[]): WaterReport {
  return {
    id: r.id as string,
    number: r.number as number,
    token: r.token as string,
    customerName: (r.customer_name as string) ?? null,
    address: (r.address as string) ?? null,
    waterSource: (r.water_source as string) ?? null,
    utilityName: (r.utility_name as string) ?? null,
    score: (r.score as number) ?? null,
    notes: (r.notes as string) ?? null,
    recommendedSkus: (r.recommended_skus as string[]) ?? [],
    testedAt: new Date(r.tested_at as string),
    readings: readings.map((x) => ({
      analyte: x.analyte as string,
      value: Number(x.value),
      unit: x.unit as string,
      guidelineValue: x.guideline_value != null ? Number(x.guideline_value) : null,
      guidelineLabel: (x.guideline_label as string) ?? null,
      overGuideline: x.over_guideline as boolean,
      source: x.source as string,
    })),
  };
}

export async function loadReportByToken(tok: string): Promise<WaterReport | null> {
  const { rows } = await db().query(`select * from water_reports where token = $1`, [tok]);
  if (!rows[0]) return null;
  const rd = await db().query(`select * from water_report_readings where water_report_id = $1 order by sort`, [rows[0].id]);
  return toReport(rows[0], rd.rows);
}

export async function loadReports(limit = 100): Promise<{ number: number; token: string; customerName: string | null; address: string | null; score: number | null; testedAt: Date }[]> {
  const { rows } = await db().query(`select number, token, customer_name, address, score, tested_at from water_reports order by tested_at desc limit $1`, [limit]);
  return rows.map((r) => ({ number: r.number as number, token: r.token as string, customerName: (r.customer_name as string) ?? null, address: (r.address as string) ?? null, score: (r.score as number) ?? null, testedAt: new Date(r.tested_at as string) }));
}
