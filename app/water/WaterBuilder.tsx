"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Preset panel: the readings a rep takes in the home, with the EPA/health guideline each is judged against.
const PANEL = [
  { analyte: "Total hardness", unit: "gpg", guidelineValue: 7, guidelineLabel: "Soft-water target" },
  { analyte: "Chlorine", unit: "ppm", guidelineValue: 4, guidelineLabel: "EPA MRDL" },
  { analyte: "PFAS (total)", unit: "ppt", guidelineValue: 4, guidelineLabel: "EPA MCL" },
  { analyte: "Lead", unit: "ppb", guidelineValue: 15, guidelineLabel: "EPA action level" },
  { analyte: "TDS", unit: "ppm", guidelineValue: 500, guidelineLabel: "EPA secondary" },
  { analyte: "pH", unit: "", guidelineValue: 8.5, guidelineLabel: "EPA secondary max" },
];

export default function WaterBuilder() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [meta, setMeta] = useState({ customerName: "", address: "", utilityName: "", waterSource: "city", notes: "" });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const readings = PANEL
      .filter((p) => vals[p.analyte] !== undefined && vals[p.analyte] !== "")
      .map((p) => ({ analyte: p.analyte, unit: p.unit, guidelineValue: p.guidelineValue, guidelineLabel: p.guidelineLabel, value: Number(vals[p.analyte]), source: "in_home" as const }));
    try {
      const res = await fetch("/api/water-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...meta, readings }),
      });
      const b = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
      if (!res.ok || !b.token) throw new Error(b.error ?? "Couldn't save the report");
      router.push(`/r/${b.token}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="wr-form" onSubmit={submit}>
      {error && <p className="error">{error}</p>}
      <div className="wr-form-grid">
        <label>Customer<input value={meta.customerName} onChange={(e) => setMeta({ ...meta, customerName: e.target.value })} /></label>
        <label>Address<input value={meta.address} onChange={(e) => setMeta({ ...meta, address: e.target.value })} /></label>
        <label>Utility<input value={meta.utilityName} onChange={(e) => setMeta({ ...meta, utilityName: e.target.value })} /></label>
        <label>Water source
          <select value={meta.waterSource} onChange={(e) => setMeta({ ...meta, waterSource: e.target.value })}>
            <option value="city">City</option><option value="well">Well</option>
          </select>
        </label>
      </div>

      <h2 className="section">Readings</h2>
      <div className="wr-panel">
        {PANEL.map((p) => (
          <label key={p.analyte} className="wr-panel-row">
            <span className="wr-panel-name">{p.analyte} <em className="muted">{p.unit}</em></span>
            <input type="number" step="any" inputMode="decimal" value={vals[p.analyte] ?? ""} onChange={(e) => setVals({ ...vals, [p.analyte]: e.target.value })} placeholder="—" />
            <span className="muted wr-panel-guide">guideline {p.guidelineValue} {p.unit}</span>
          </label>
        ))}
      </div>

      <label className="wr-notes">Notes for the customer<textarea rows={3} value={meta.notes} onChange={(e) => setMeta({ ...meta, notes: e.target.value })} /></label>

      <div className="page-actions">
        <button type="submit" className="btn-primary page-btn" disabled={busy}>{busy ? "Saving…" : "Create report"}</button>
        <a className="btn-outline page-btn" href="/water">Cancel</a>
      </div>
    </form>
  );
}
