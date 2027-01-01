create extension if not exists btree_gist;

create table clinicians (id int generated always as identity primary key, name_ar text not null, name_en text not null);
create table services (id int generated always as identity primary key, name_ar text not null, name_en text not null, minutes int not null check (minutes between 5 and 240));
create table clinician_services (clinician_id int references clinicians, service_id int references services, primary key (clinician_id, service_id));

create table patients (
  id            bigint generated always as identity primary key,
  name          text not null check (length(name) between 1 and 120),
  phone         text not null unique check (phone ~ '^\+\d{8,15}$'),
  language      text not null default 'ar' check (language in ('ar', 'en')),
  opted_out     boolean not null default false,
  last_wrote_at timestamptz
);

create table appointments (
  id           bigint generated always as identity primary key,
  clinician_id int not null references clinicians,
  patient_id   bigint not null references patients,
  service_id   int not null references services,
  during       tstzrange not null check (not isempty(during)),
  status       text not null default 'booked' check (status in ('booked', 'cancelled', 'moved')),
  booked_by    text not null default 'reception',
  created_at   timestamptz not null default now(),
  -- The last line of defence. Whatever the code does, one doctor or one patient can't be in two places.
  constraint doctor_free  exclude using gist (clinician_id with =, during with &&) where (status = 'booked'),
  constraint patient_free exclude using gist (patient_id with =, during with &&) where (status = 'booked')
);

-- Only what is needed to choose a time. No symptoms, no diagnosis, no notes.
create table waiting (
  id             bigint generated always as identity primary key,
  patient_id     bigint not null references patients,
  service_id     int not null references services,
  clinician_id   int references clinicians,                 -- null: any doctor
  urgent         boolean not null default false,            -- set by staff, never by the system
  from_day       date,
  to_day         date,
  weekdays       int[],                                     -- 0 is Monday; null: any day
  from_time      time not null default '00:00',
  to_time        time not null default '23:59',
  notice_minutes int not null default 60 check (notice_minutes between 0 and 10080),
  appointment_id bigint references appointments,            -- a later appointment they would give up
  status         text not null default 'waiting' check (status in ('waiting', 'booked', 'left')),
  created_at     timestamptz not null default now()
);
create unique index one_place_per_service on waiting (patient_id, service_id) where status = 'waiting';

create table openings (
  id             bigint generated always as identity primary key,
  clinician_id   int not null references clinicians,
  during         tstzrange not null,
  status         text not null default 'open' check (status in ('open', 'filled', 'unfilled', 'closed')),
  reason         text,
  freed_by       bigint not null unique references appointments,   -- one cancellation opens one slot, once
  filled_by      bigint references appointments,
  round          int not null default 0,
  next_action_at timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  finished_at    timestamptz,
  exclude using gist (clinician_id with =, during with &&) where (status = 'open')
);
create index openings_due on openings (next_action_at) where status = 'open';

create table offers (
  id          bigint generated always as identity primary key,
  opening_id  bigint not null references openings,
  waiting_id  bigint not null references waiting,
  patient_id  bigint not null references patients,
  round       int not null,
  status      text not null default 'queued' check (status in ('queued', 'sent', 'accepted', 'declined', 'expired', 'gone', 'undelivered')),
  window_seconds int not null,
  because     jsonb not null default '[]',
  unclear     int not null default 0,
  sent_at     timestamptz,
  expires_at  timestamptz,
  answered_at timestamptz,
  unique (opening_id, patient_id)
);
create unique index one_winner on offers (opening_id) where status = 'accepted';
create unique index one_live_offer_per_patient on offers (patient_id) where status in ('queued', 'sent');

-- Both directions. An outgoing message is written in the same transaction as the change it reports.
create table messages (
  id           bigint generated always as identity primary key,
  patient_id   bigint not null references patients,
  direction    text not null check (direction in ('in', 'out')),
  key          text,                                        -- out: which text. in: text, button or another type
  vals         jsonb not null default '{}',
  body         text,
  offer_id     bigint references offers,
  status       text not null check (status in ('queued', 'sending', 'sent', 'delivered', 'read', 'failed', 'dropped', 'received', 'reading', 'handled')),
  reading      jsonb,
  attempts     int not null default 0,
  next_try_at  timestamptz not null default now(),
  wa_id        text unique,
  error        text,
  created_at   timestamptz not null default now()
);
create index messages_due on messages (next_try_at) where status in ('queued', 'sending', 'received', 'reading');

create table alerts (
  id bigint generated always as identity primary key, kind text not null, patient_id bigint references patients, opening_id bigint references openings,
  detail text, created_at timestamptz not null default now(), done_at timestamptz, done_by text
);

-- Who did what. The application can add to it, never change it.
create table events (
  id bigint generated always as identity primary key, at timestamptz not null default now(), opening_id bigint references openings, patient_id bigint references patients,
  actor text not null, what text not null, detail jsonb not null default '{}'
);
create index events_opening on events (opening_id, id);

grant usage on schema public to makan_app;
grant select, insert, update on patients, appointments, waiting, openings, offers, messages, alerts to makan_app;
grant select, insert on events to makan_app;
grant select on clinicians, services, clinician_services to makan_app;
