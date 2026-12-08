import type { NextRequest } from "next/server";
import { currentSession } from "@/lib/auth";
import { logCall } from "@/lib/setter/leads";
import { body, respond } from "../_respond";

export const dynamic = "force-dynamic";

/** POST { leadId, direction?, durationSeconds?, outcome?, note?, callBackAt? } — log a call and advance the lead. */
export async function POST(req: NextRequest) {
  const input = await body(req);
  return respond(async () => {
    const s = await currentSession();
    return logCall({ ...input, setterId: s?.personId ?? null }, `web:calls:${s?.userId ?? "?"}`);
  });
}
