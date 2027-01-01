create extension if not exists vector;

create table staff (id int generated always as identity primary key, login text not null unique, name text not null, role text not null check (role in ('agent', 'lead')), password text not null, active boolean not null default true);

create table login_codes (phone text primary key, code text not null, tries int not null default 0, sent int not null default 1, day date not null default current_date, expires_at timestamptz not null);

create table chats (
  id uuid primary key default gen_random_uuid(), customer_id text not null, name text not null, language text not null default 'ar', handled_by text not null default 'sanad' check (handled_by in ('sanad', 'person', 'closed')),
  staff_id int references staff, handover_reason text, tokens int not null default 0, created_at timestamptz not null default now(), touched_at timestamptz not null default now()
);
create unique index one_open_chat on chats (customer_id) where handled_by <> 'closed';

create table messages (
  id bigint generated always as identity primary key, chat_id uuid not null references chats on delete cascade, sender text not null check (sender in ('customer', 'sanad', 'person', 'system')),
  body text not null, sources jsonb not null default '[]', action_id bigint, staff_id int references staff, created_at timestamptz not null default now()
);
create index messages_chat on messages (chat_id, id);

-- One run answers what the customer wrote. Its whole state is here, so any worker can go on with it.
create table runs (
  id bigint generated always as identity primary key, chat_id uuid not null references chats on delete cascade, status text not null default 'queued' check (status in ('queued', 'running', 'waiting', 'done', 'failed')),
  transcript jsonb not null default '[]', seen_message bigint not null default 0, claims int not null default 0, model_calls int not null default 0, rejected int not null default 0, tries int not null default 0,
  run_at timestamptz not null default now(), locked_until timestamptz, created_at timestamptz not null default now(), finished_at timestamptz
);
-- While a run is open, new messages join it instead of starting another.
create unique index one_open_run on runs (chat_id) where status in ('queued', 'running', 'waiting');

-- Everything that changes something outside. It exists here before it happens.
create table actions (
  id bigint generated always as identity primary key, chat_id uuid not null references chats on delete cascade, run_id bigint not null references runs on delete cascade, call_id text not null,
  tool text not null, args jsonb not null, amount numeric(10, 2), order_id text not null, needs_approval boolean not null, why text not null,
  status text not null default 'proposed' check (status in ('proposed', 'awaiting_approval', 'ready', 'running', 'done', 'refused', 'dropped', 'failed')),
  decided_by int references staff, note text, result jsonb, sent_at timestamptz, tries int not null default 0, run_at timestamptz not null default now(), locked_until timestamptz,
  created_at timestamptz not null default now(), finished_at timestamptz, unique (run_id, call_id)
);
-- The same thing can't be asked for twice while the first is still open.
create unique index one_open_action on actions (order_id, tool, (args->>'sku')) nulls not distinct where status in ('proposed', 'awaiting_approval', 'ready', 'running');

-- What Sanad did, step by step. Can be added to, never changed.
create table steps (
  id bigint generated always as identity primary key, chat_id uuid not null, run_id bigint, at timestamptz not null default now(), kind text not null, name text not null, detail jsonb not null default '{}',
  tokens_in int not null default 0, tokens_out int not null default 0, ms int not null default 0
);
create index steps_chat on steps (chat_id, id);
create index steps_day on steps (at) where tokens_in > 0;

create table tickets (chat_id uuid primary key references chats on delete cascade, subject text not null, body text not null, external_id text, tries int not null default 0, run_at timestamptz not null default now(), locked_until timestamptz, sent_at timestamptz, error text);

create table sections (id int generated always as identity primary key, doc text not null, language text not null, n int not null, title text not null, body text not null, hash text not null, words tsvector not null, embedding vector(768), unique (doc, language, n));
create index sections_words on sections using gin (words);
