/** Phone + source formatting shared by server pages and client islands (no server imports). */
export function formatPhone(p: string | null | undefined): string {
  if (!p) return "—";
  const d = p.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p;
}

const SOURCE_LABEL: Record<string, string> = {
  crm: "From the CRM", facebook: "Facebook", referral: "Referral",
  mailer: "Mailer", canvass: "Canvass", import: "Imported list", manual: "Added by hand",
};
export function sourceLabel(source: string, detail: string | null): string {
  const base = SOURCE_LABEL[source] ?? source;
  return detail ? `${base} · ${detail}` : base;
}
