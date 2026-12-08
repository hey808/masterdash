/** Local demo data for the setter + water screens. Safe to re-run: it clears
 * its own rows (source 'demo'/'demo-crm' leads and the demo report) first.
 * Never for prod. */
import { closeDb, db, tx } from "../src/lib/db";
import { createReport } from "../src/lib/water/reports";

type Seed = { name: string; phone: string; source: string; detail: string | null; addr: string | null;
  stage?: string; listImport?: boolean; created?: string; lastAttempt?: string; lastInbound?: string; callBack?: string; nextTry?: string };

const LEADS: Seed[] = [
  { name: "Mark & Sandy Allen", phone: "+19105550015", source: "demo", detail: "Inbound", addr: "5910 Harris Cove Ln, North Myrtle Beach, SC",
    stage: "attempt_2", lastAttempt: "2 hours", lastInbound: "20 minutes" },
  { name: "Chris Hutcheson", phone: "+17315553848", source: "demo", detail: "Referral", addr: null, created: "12 minutes" },
  { name: "Kathleen Kolasky", phone: "+19105556646", source: "demo", detail: "Brock Mailer", addr: "1205 Fence Post Ln, Carolina Shores",
    stage: "call_back", lastAttempt: "3 hours", callBack: "5 minutes" },
  { name: "Leon Long", phone: "+19105551709", source: "demo", detail: "Jayden Drop", addr: "870 Buttonwood Dr, Conway, SC",
    stage: "attempt_1", lastAttempt: "6 hours", nextTry: "10 minutes" },
  { name: "Anna Hartley", phone: "+18285559777", source: "demo-crm", detail: null, addr: null, listImport: true, created: "32 days" },
  { name: "William Smith", phone: "+19105552943", source: "demo-crm", detail: null, addr: null, listImport: true, created: "33 days" },
  { name: "Patti Baldwin", phone: "+16235552130", source: "demo", detail: "Ben Drop", addr: "1882 Nowa Run, Summerville, SC", stage: "appt_scheduled" },
];

const past = (iv?: string) => (iv ? `now() - interval '${iv}'` : "null");

async function main() {
  const loc = (await db().query(`select id from locations where slug = 'wilmington'`)).rows[0]?.id ?? null;

  await tx("seed", async (c) => {
    await c.query(`delete from water_reports where notes = 'demo-seed'`);
    await c.query(`delete from leads where source in ('demo','demo-crm')`);
    for (const l of LEADS) {
      await c.query(
        `insert into leads (display_name, phone, address, source, source_detail, location_id, is_list_import,
           stage, created_at, last_attempt_at, last_inbound_at, call_back_at, next_try_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,
           ${l.created ? past(l.created) : "now()"}, ${past(l.lastAttempt)}, ${past(l.lastInbound)}, ${past(l.callBack)}, ${past(l.nextTry)})`,
        [l.name, l.phone, l.addr, l.source, l.detail, loc, l.listImport ?? false, l.stage ?? "new_lead"],
      );
    }
  });

  const rep = await createReport(
    {
      customerName: "Mark & Sandy Allen",
      address: "5910 Harris Cove Ln, North Myrtle Beach, SC",
      waterSource: "city",
      utilityName: "Grand Strand Water & Sewer Authority",
      notes: "demo-seed",
      recommendedSkus: ["CHLOR-A-SOFT-SYS", "RO"],
      readings: [
        { analyte: "Total hardness", value: 12, unit: "gpg", guidelineValue: 7, guidelineLabel: "Soft-water target" },
        { analyte: "Chlorine", value: 2.1, unit: "ppm", guidelineValue: 4, guidelineLabel: "EPA MRDL" },
        { analyte: "PFAS (total)", value: 36, unit: "ppt", guidelineValue: 4, guidelineLabel: "EPA MCL" },
        { analyte: "Lead", value: 3.2, unit: "ppb", guidelineValue: 15, guidelineLabel: "EPA action level" },
        { analyte: "TDS", value: 210, unit: "ppm", guidelineValue: 500, guidelineLabel: "EPA secondary" },
      ],
    },
    "seed",
    null,
  );
  console.log(`seeded ${LEADS.length} demo leads + water report #${rep.number} (score ${""})`, rep);
}

main().then(closeDb, async (e) => { console.error(e); await closeDb(); process.exit(1); });
