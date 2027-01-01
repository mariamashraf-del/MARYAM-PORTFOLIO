create table staff (id int generated always as identity primary key, login text unique not null, name text not null, role text not null check (role in ('clerk', 'manager')), password text not null, active bool not null default true);

-- One file from one email, or uploaded. The file itself stays here, unchanged.
create table documents (
  id int generated always as identity primary key,
  status text not null default 'new' check (status in ('new', 'read', 'needs_person', 'approved', 'returned', 'rejected', 'filed', 'same_file')),
  came_from text not null check (came_from in ('email', 'upload')),
  message_id text, sender text, subject text, file_name text not null,
  file bytea not null, sha256 text not null,
  same_as int references documents,
  replaces int references documents,
  kind text not null default 'invoice',
  fields jsonb not null default '{}', lines jsonb not null default '[]',
  supplier_id text, supplier jsonb, order_id text, order_data jsonb, number_key text,
  total numeric(14, 2),
  findings jsonb not null default '[]', first_findings jsonb,
  edited bool not null default false,
  version int not null default 1,
  decided_by int references staff, decided_at timestamptz, reason text,
  created_at timestamptz not null default now(), read_at timestamptz,
  run_at timestamptz not null default now(), locked_until timestamptz, tries int not null default 0, problem text,
  unique (message_id, sha256)
);
create index on documents (sha256);
create index on documents (supplier_id, number_key);
create index on documents (order_id);
-- The same order, supplier and number can only be approved once, whatever the code does.
create unique index once_approved on documents (supplier_id, number_key) where status = 'approved' and number_key is not null;

create table pages (document_id int references documents, n int, image bytea not null, scanned bool not null, ratio real not null, words jsonb not null, primary key (document_id, n));

-- What a person taught Mizan: this supplier calls our item so.
create table aliases (supplier_id text, name text, sku text not null, staff_id int references staff, primary key (supplier_id, name));

create table events (id bigint generated always as identity primary key, document_id int references documents, staff_id int references staff, what text not null, detail jsonb not null default '{}', at timestamptz not null default now());
create index on events (document_id);

create table mails (
  id int generated always as identity primary key, document_id int references documents, week date,
  recipient text not null, subject text not null, body text not null, created_at timestamptz not null default now(), sent_at timestamptz,
  run_at timestamptz not null default now(), locked_until timestamptz, tries int not null default 0, problem text
);

-- A fixed row in the sheet for every entry. Writing it twice changes nothing.
create table sheet_rows (
  id int generated always as identity primary key, tab text not null, key text not null, row_no int not null, cells jsonb not null, sent_at timestamptz,
  run_at timestamptz not null default now(), locked_until timestamptz, tries int not null default 0, problem text,
  unique (tab, key), unique (tab, row_no)
);

create table mailbox (name text primary key, validity bigint not null, last_uid bigint not null);
create table ai_use (day date primary key, calls int not null default 0, tokens int not null default 0);
