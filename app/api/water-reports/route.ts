import type { NextRequest } from "next/server";
import { currentSession } from "@/lib/auth";
import { createReport } from "@/lib/water/reports";
import { body, respond } from "../_respond";

export const dynamic = "force-dynamic";

/** POST { customerName?, address?, waterSource?, utilityName?, readings[], recommendedSkus[], leadId? } */
export async function POST(req: NextRequest) {
  const input = await body(req);
  return respond(async () => {
    const s = await currentSession();
    return createReport(input, `web:water:${s?.userId ?? "?"}`, s?.personId ?? null);
  });
}
