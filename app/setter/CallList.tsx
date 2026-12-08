"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CallListItem } from "@/lib/setter/leads";
import { formatPhone, sourceLabel } from "@/lib/setter/format";

type Lead = Omit<CallListItem, "createdAt" | "lastAttemptAt" | "lastInboundAt" | "callBackAt" | "nextTryAt">;

const OUTCOMES: { key: string; label: string }[] = [
  { key: "booked", label: "Booked a test" },
  { key: "call_back", label: "Call back" },
  { key: "no_answer", label: "No answer" },
  { key: "left_vm", label: "Left voicemail" },
  { key: "not_interested", label: "Not interested" },
  { key: "bad_number", label: "Bad number" },
];

export default function CallList({ leads }: { leads: Lead[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());

  async function log(leadId: string, outcome: string) {
    setBusy(leadId);
    setError(null);
    try {
      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId, direction: "outbound", outcome, durationSeconds: outcome === "no_answer" ? 15 : 95 }),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't log the call");
      setDone((d) => new Set(d).add(leadId));
      setOpen(null);
      setTimeout(() => router.refresh(), 400);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (leads.length === 0) return <p className="empty">Nobody to call right now. Nice work.</p>;

  return (
    <div className="lead-list">
      {error && <p className="error">{error}</p>}
      {leads.map((l, i) => (
        <div key={l.id} className={`lead-row${done.has(l.id) ? " is-done" : ""}`}>
          <span className="lead-acc" data-crm={l.source === "crm" || l.isListImport ? "1" : "0"} />
          <span className="lead-idx">{i + 1}</span>
          <div className="lead-main">
            <div className="lead-name">{l.name}{l.sourceDetail && l.source !== "crm" ? <span className="lead-tag"> ({l.sourceDetail})</span> : null}</div>
            <div className="lead-reason">{l.reason}</div>
            <div className="lead-src">{sourceLabel(l.source, l.source === "crm" ? null : null)}{l.address ? ` · ${l.address}` : ""}</div>
          </div>
          <div className="lead-right">
            {open === l.id ? (
              <div className="call-actions">
                {OUTCOMES.map((o) => (
                  <button key={o.key} type="button" className="call-opt" disabled={busy === l.id} onClick={() => log(l.id, o.key)}>{o.label}</button>
                ))}
                <button type="button" className="call-opt cancel" onClick={() => setOpen(null)}>Cancel</button>
              </div>
            ) : (
              <>
                <span className="lead-phone">{formatPhone(l.phone)}</span>
                <button type="button" className={`call-btn${done.has(l.id) ? " logged" : ""}`} onClick={() => setOpen(l.id)} disabled={done.has(l.id)}>
                  {done.has(l.id) ? "✓ Logged" : "📞 Call"}
                </button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
