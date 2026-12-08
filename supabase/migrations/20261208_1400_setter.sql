-- The setter side (what AquaReport did on the front of the sale) brought into
-- the ledger app: leads, the calls placed against them, and the water reports a
-- rep leaves after the in-home test. Deals, payments and agreements already live
-- in the earlier migrations; a lead points at its deal once it closes.

-- ── Leads ───────────────────────────────────────────────────────────────────
create table leads (
  id                 uuid primary key default gen_random_uuid(),
  location_id        uuid references locations(id),
  first_name         text,
  last_name          text,
  display_name       text not null check (length(trim(display_name)) > 0),
  phone              text,                       -- E.164 where known
  email              text,
  address            text,
  city               text,
  state              text,
  zip                text,
  water_source       text not null default 'unknown' check (water_source in ('city','well','unknown')),
  source             text not null default 'crm', -- facebook, referral, mailer, canvass, crm, import, ...
  source_detail      text,                        -- campaign / ad / canvasser note
  is_list_import     boolean not null default false, -- bulk-loaded lists stay out of time-to-first-call
  stage              text not null default 'new_lead' check (stage in (
                       'new_lead','attempt_1','attempt_2','attempt_3','stale','follow_up',
                       'call_back','appt_scheduled','needs_new_time','tested',
                       'agreement_sent','sold','installed','lost')),
  assigned_setter_id uuid references people(id),
  next_try_at        timestamptz,                 -- when the next attempt is due
  call_back_at       timestamptz,                 -- a promised call back
  last_inbound_at    timestamptz,                 -- lead called, left a voicemail or texted
  last_attempt_at    timestamptz,
  deal_id            uuid references deals(id) on delete set null,
  external_ids       jsonb not null default '{}', -- {"ghl":"...","aquareport":"..."}
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
-- One lead per phone per market; a null phone never clashes.
create unique index leads_phone_location_key on leads (location_id, phone) where phone is not null;
create index leads_stage_idx on leads (stage);
create index leads_setter_idx on leads (assigned_setter_id);
-- Unique per AquaReport id so the importer can upsert; the many leads with no
-- aquareport id have a null expression value, and nulls don't clash.
create unique index leads_aquareport_key on leads ((external_ids->>'aquareport'));

-- ── Calls (placed from the app, or logged from the dialer) ──────────────────
create table calls (
  id               uuid primary key default gen_random_uuid(),
  lead_id          uuid not null references leads(id) on delete cascade,
  setter_id        uuid references people(id),
  direction        text not null check (direction in ('outbound','inbound','voicemail_in','sms_in')),
  origin           text not null default 'app' check (origin in ('app','dialer')),
  started_at       timestamptz not null default now(),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  outcome          text check (outcome in ('no_answer','left_vm','bad_number','not_interested',
                                           'call_back','booked','wrong_person','other')),
  note             text,
  recording_url    text,
  external_id      text,
  created_at       timestamptz not null default now()
);
create index calls_lead_idx on calls (lead_id, started_at);
create index calls_started_idx on calls (started_at);
create unique index calls_external_key on calls (external_id) where external_id is not null;

-- ── Water reports (what the rep leaves after the in-home test) ──────────────
create sequence water_report_number_seq start 1001;
create table water_reports (
  id               uuid primary key default gen_random_uuid(),
  number           bigint not null unique default nextval('water_report_number_seq'),
  token            text not null unique,          -- secret for the customer's share link
  lead_id          uuid references leads(id) on delete set null,
  deal_id          uuid references deals(id) on delete set null,
  location_id      uuid references locations(id),
  rep_id           uuid references people(id),
  customer_name    text,
  address          text,
  water_source     text check (water_source in ('city','well')),
  utility_name     text,
  score            integer check (score between 0 and 100),  -- ClearFlow Water Score
  notes            text,
  recommended_skus text[] not null default '{}',
  tested_at        timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table water_report_readings (
  id               uuid primary key default gen_random_uuid(),
  water_report_id  uuid not null references water_reports(id) on delete cascade,
  analyte          text not null,                 -- hardness, tds, chlorine, iron, ph, pfas, lead, ...
  value            numeric not null,
  unit             text not null,                 -- gpg, ppm, ppt, ppb, ph
  guideline_value  numeric,                       -- EPA MCL / health goal used for the flag
  guideline_label  text,
  over_guideline   boolean not null default false,
  source           text not null default 'in_home' check (source in ('in_home','utility_ccr','lab')),
  sort             integer not null default 0
);
create index water_readings_report_idx on water_report_readings (water_report_id, sort);

-- ── Audit + RLS, same pattern as the rest of the ledger ─────────────────────
-- The app connects as the owner/service role and bypasses RLS; enabling it keeps
-- lead names, phones and addresses off the project's public Data API.
do $$
declare t text;
begin
  foreach t in array array['leads','calls','water_reports','water_report_readings'] loop
    execute format('create trigger %I_audit after insert or update or delete on %I for each row execute function audit_row(''id'')', t, t);
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
