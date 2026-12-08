import type { NextRequest } from "next/server";
import { currentSession } from "@/lib/auth";
import { createLead } from "@/lib/setter/leads";
import { body, respond } from "../_respond";

export const dynamic = "force-dynamic";

/** POST { displayName, phone?, address?, source?, sourceDetail?, locationSlug? } */
export async function POST(req: NextRequest) {
  const input = await body(req);
  return respond(async () => {
    const s = await currentSession();
    return createLead(input, `web:leads:${s?.userId ?? "?"}`);
  });
}
