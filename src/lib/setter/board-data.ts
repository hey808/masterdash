/** Board numbers straight from the database: dials, good dials, booked, time to
 * first call, and sits by rep (from appointment dispositions). */
import { db } from "../db";
import { GOOD_DIAL_SECONDS } from "./board";

export interface BoardData {
  dials: number;
  goodDials: number;
  booked: number;
  bookedPerGoodDial: number | null;
  medianSecondsToFirstCall: number | null;
  sits: number;
  sold: number;
  soldPerSit: number | null;
  setters: { name: string; dials: number; good: number; booked: number }[];
  reps: { name: string; sits: number; sold: number; declined: number; rescheduled: number }[];
}

export async function loadBoard(from: Date, to: Date): Promise<BoardData> {
  const f = from.toISOString();
  const t = to.toISOString();
  const g = GOOD_DIAL_SECONDS;

  const head = await db().query(
    `with dials as (
        select c.*, p.name setter from calls c left join people p on p.id = c.setter_id
        where c.direction = 'outbound' and c.started_at >= $1 and c.started_at < $2
     ),
     firstcall as (
        select c.lead_id, min(c.started_at) first_at from calls c
        where c.direction = 'outbound' group by c.lead_id
     ),
     ttfc as (
        select extract(epoch from (fc.first_at - l.created_at)) secs
        from leads l join firstcall fc on fc.lead_id = l.id
        where l.is_list_import = false and l.created_at >= $1 and l.created_at < $2
     )
     select
       (select count(*) from dials)::int dials,
       (select count(*) from dials where duration_seconds >= $3)::int good,
       (select count(*) from calls where outcome = 'booked' and started_at >= $1 and started_at < $2)::int booked,
       (select percentile_cont(0.5) within group (order by secs) from ttfc) median_ttfc`,
    [f, t, g],
  );
  const h = head.rows[0];

  const settersQ = await db().query(
    `select coalesce(p.name,'Unassigned') name,
       count(*) filter (where c.direction='outbound')::int dials,
       count(*) filter (where c.direction='outbound' and c.duration_seconds >= $3)::int good,
       count(*) filter (where c.outcome='booked')::int booked
     from calls c left join people p on p.id = c.setter_id
     where c.started_at >= $1 and c.started_at < $2
     group by 1 order by dials desc`,
    [f, t, g],
  );

  const repsQ = await db().query(
    `select coalesce(p.name,'Unassigned') name,
       count(*)::int sits,
       count(*) filter (where ad.outcome='closed')::int sold,
       count(*) filter (where ad.outcome='declined')::int declined,
       count(*) filter (where ad.outcome='rescheduled')::int rescheduled
     from appointment_dispositions ad left join people p on p.id = ad.person_id
     where ad.appointment_day >= $1::date and ad.appointment_day <= $2::date
     group by 1 order by sits desc`,
    [from.toISOString().slice(0, 10), to.toISOString().slice(0, 10)],
  );

  const sits = repsQ.rows.reduce((a, r) => a + (r.sits as number), 0);
  const sold = repsQ.rows.reduce((a, r) => a + (r.sold as number), 0);
  return {
    dials: h.dials,
    goodDials: h.good,
    booked: h.booked,
    bookedPerGoodDial: h.good ? h.booked / h.good : null,
    medianSecondsToFirstCall: h.median_ttfc != null ? Math.round(Number(h.median_ttfc)) : null,
    sits,
    sold,
    soldPerSit: sits ? sold / sits : null,
    setters: settersQ.rows.map((r) => ({ name: r.name as string, dials: r.dials as number, good: r.good as number, booked: r.booked as number })),
    reps: repsQ.rows.map((r) => ({ name: r.name as string, sits: r.sits as number, sold: r.sold as number, declined: r.declined as number, rescheduled: r.rescheduled as number })),
  };
}
