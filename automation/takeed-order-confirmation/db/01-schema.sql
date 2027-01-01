-- Takeed: cash-on-delivery order confirmation.
-- n8n's role can only call the functions in 02-functions.sql. It cannot read or write a table directly.
create schema takeed;
set search_path = takeed;

create table settings (
  key   text primary key,
  value jsonb not null
);

create table customers (
  id          bigint generated always as identity primary key,
  phone       text not null unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  name        text not null,
  language    text not null default 'ar' check (language in ('ar', 'en')),
  opted_out   boolean not null default false,
  delivered   int not null default 0 check (delivered >= 0),
  refused     int not null default 0 check (refused >= 0),
  last_wrote  timestamptz,
  created_at  timestamptz not null default now()
);

create type order_status as enum
  ('new', 'awaiting_customer', 'needs_review', 'confirmed', 'shipped', 'delivered', 'refused', 'cancelled');

create table orders (
  id              bigint generated always as identity primary key,
  shop_order_id   text not null unique,
  customer_id     bigint not null references customers,
  status          order_status not null default 'new',
  payment         text not null check (payment in ('cod', 'prepaid')),
  total           numeric(12, 2) not null check (total >= 0),
  currency        text not null check (currency ~ '^[A-Z]{3}$'),
  items           jsonb not null,
  address_text    text not null,
  address         jsonb not null default '{}',
  address_missing text[] not null default '{}',
  risk_score      int,
  risk_band       text check (risk_band in ('low', 'medium', 'high')),
  risk_reasons    jsonb not null default '[]',
  customer_ok     boolean not null default false,
  asked           text,
  unclear_replies int not null default 0,
  reminders       int not null default 0,
  ship_attempts   int not null default 0,
  deliver_on      date,
  review_reason   text,
  tracking        text unique,
  next_action_at  timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index orders_customer on orders (customer_id, created_at desc);
create index orders_due on orders (next_action_at) where next_action_at is not null;

-- Which status may follow which. move_order() refuses anything else, whoever asks.
create table order_moves (
  from_status order_status,
  to_status   order_status,
  primary key (from_status, to_status)
);
insert into order_moves values
  ('new', 'awaiting_customer'), ('new', 'confirmed'), ('new', 'needs_review'),
  ('awaiting_customer', 'confirmed'), ('awaiting_customer', 'needs_review'), ('awaiting_customer', 'cancelled'),
  ('needs_review', 'confirmed'), ('needs_review', 'awaiting_customer'), ('needs_review', 'cancelled'),
  ('confirmed', 'shipped'), ('confirmed', 'needs_review'), ('confirmed', 'cancelled'),
  ('shipped', 'delivered'), ('shipped', 'refused');

create table messages (
  id          bigint generated always as identity primary key,
  customer_id bigint not null references customers,
  order_id    bigint references orders,
  direction   text not null check (direction in ('in', 'out')),
  kind        text not null,
  body        text not null,
  dedupe_key  text unique,
  wa_id       text unique,
  status      text not null default 'queued' check (status in ('queued', 'sent', 'delivered', 'read', 'failed', 'received')),
  reading     jsonb,
  created_at  timestamptz not null default now()
);
create index messages_order on messages (order_id, id);

-- The audit trail. Rows are only ever added.
create table order_events (
  id       bigint generated always as identity primary key,
  order_id bigint not null references orders,
  actor    text not null,
  what     text not null,
  detail   jsonb not null default '{}',
  at       timestamptz not null default now()
);
create index order_events_order on order_events (order_id, id);

-- Everything that arrives is stored here before anything acts on it.
-- "lane" is the customer's phone: events in one lane are handled one at a time, in order.
create table inbox (
  id           bigint generated always as identity primary key,
  source       text not null,
  external_id  text not null,
  lane         text not null,
  payload      jsonb not null,
  status       text not null default 'pending' check (status in ('pending', 'working', 'done', 'failed')),
  attempts     int not null default 0,
  last_error   text,
  handed_over  boolean not null default false,  -- its order went to a person, so nobody has to look at the event
  decision     jsonb,  -- what was decided, so that a retry carries on instead of deciding again
  available_at timestamptz not null default now(),
  locked_until timestamptz,
  received_at  timestamptz not null default now(),
  finished_at  timestamptz,
  unique (source, external_id)
);
create index inbox_open on inbox (lane, id) where status in ('pending', 'working');

create table workflow_errors (
  id       bigint generated always as identity primary key,
  workflow text not null,
  node     text,
  message  text not null,
  at       timestamptz not null default now()
);
