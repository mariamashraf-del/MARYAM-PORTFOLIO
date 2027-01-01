create extension if not exists vector;
create extension if not exists btree_gist;

create table homes (
  id int generated always as identity primary key, ref text not null unique, purpose text not null check (purpose in ('buy', 'rent')), area text not null, type text not null,
  price int not null check (price > 0), bedrooms int not null, bathrooms int not null, size int not null, floor int, ready boolean not null, installments boolean not null,
  features text[] not null default '{}', available boolean not null default true
);
create index homes_search on homes (purpose, area, price) where available;

-- The description, sentence by sentence. Whatever Wusla says about a home is one of these sentences or one of the facts above.
create table sentences (home_id int not null references homes on delete cascade, n int not null, feature text, ar text not null, en text not null, embedding vector(768), primary key (home_id, n));

create table agents (
  id int generated always as identity primary key, name_ar text not null, name_en text not null, areas text[] not null, languages text[] not null, crm_owner_id text not null unique, active boolean not null default true,
  works_from time not null default '10:00', works_to time not null default '18:00', days_off int[] not null default '{5}'  -- 0 is Sunday
);

create table chats (id uuid primary key default gen_random_uuid(), brief jsonb not null default '{}', asked text[] not null default '{}', created_at timestamptz not null default now(), touched_at timestamptz not null default now());
create table turns (id bigint generated always as identity primary key, chat_id uuid not null references chats on delete cascade, sender text not null check (sender in ('buyer', 'wusla')), body text, marks jsonb, say text, question jsonb, reading jsonb, created_at timestamptz not null default now());
create index turns_chat on turns (chat_id, id);

create table leads (
  id bigint generated always as identity primary key, chat_id uuid references chats, source text not null default 'website', external_id text, kind text not null check (kind in ('viewing', 'callback')),
  name text not null, phone text not null check (phone ~ '^\+\d{8,15}$'), language text not null, message text, brief jsonb not null default '{}', home_id int references homes, suggested int[] not null default '{}',
  agent_id int references agents, status text not null default 'offered' check (status in ('offered', 'accepted', 'unassigned', 'lost')), accept_by timestamptz, passed_by int[] not null default '{}',
  crm_contact text, crm_deal text, crm_note text, created_at timestamptz not null default now(), accepted_at timestamptz,
  unique (source, external_id)
);
create table viewings (
  id bigint generated always as identity primary key, lead_id bigint not null unique references leads, home_id int not null references homes, agent_id int not null references agents, during tstzrange not null, active boolean not null default true,
  exclude using gist (agent_id with =, during with &&) where (active),
  exclude using gist (home_id with =, during with &&) where (active)
);
create table lead_events (id bigint generated always as identity primary key, lead_id bigint not null references leads, at timestamptz not null default now(), what text not null, agent_id int references agents, detail text);

-- Work for later: tell the CRM, pass a lead on when nobody reacts, read a lead from a portal.
create table jobs (
  id bigint generated always as identity primary key, kind text not null, key text not null, payload jsonb not null default '{}', run_at timestamptz not null default now(), attempts int not null default 0,
  locked_until timestamptz, done_at timestamptz, error text, unique (kind, key)
);
create index jobs_due on jobs (run_at) where done_at is null;
-- Every webhook event counts once.
create table seen (source text not null, id text not null, at timestamptz not null default now(), primary key (source, id));
