set search_path = takeed;

create function add_event(p_source text, p_external_id text, p_lane text, p_payload jsonb) returns bigint
language sql security definer set search_path = takeed as $$
  insert into inbox (source, external_id, lane, payload) values (p_source, p_external_id, p_lane, p_payload)
  on conflict (source, external_id) do nothing
  returning id
$$;

-- Turns orders whose time has come into events, so that timers wait their turn like everything else.
create function queue_due() returns int
language sql security definer set search_path = takeed as $$
  with due as (
    insert into inbox (source, external_id, lane, payload)
    select 'timer', o.id || '@' || extract(epoch from o.next_action_at), c.phone,
           jsonb_build_object('kind', 'due', 'order_id', o.id)
    from orders o join customers c on c.id = o.customer_id
    where o.next_action_at <= now() and o.status in ('awaiting_customer', 'confirmed')
    on conflict (source, external_id) do nothing
    returning 1
  ) select count(*)::int from due
$$;

-- Hands out the next event. An event left unfinished by a crash becomes available again after two minutes.
create function take_event() returns jsonb
language plpgsql security definer set search_path = takeed as $$
declare e inbox;
begin
  select i.* into e from inbox i
  where (i.status = 'pending' and i.available_at <= now() or i.status = 'working' and i.locked_until < now())
    and not exists (select 1 from inbox b where b.lane = i.lane and b.id < i.id and b.status in ('pending', 'working'))
  order by i.id limit 1 for update skip locked;
  if e.id is null then return '{}'; end if;
  update inbox set status = 'working', attempts = attempts + 1, locked_until = now() + interval '2 minutes' where id = e.id;
  return e.payload || jsonb_build_object('event_id', e.id, 'attempt', e.attempts + 1);
end $$;

create function move_order(p_id bigint, p_to order_status) returns void
language plpgsql security definer set search_path = takeed as $$
declare now_at order_status;
begin
  select status into now_at from orders where id = p_id for update;
  if now_at is null then raise exception 'Order % does not exist', p_id; end if;
  if now_at = p_to then return; end if;
  if not exists (select 1 from order_moves where from_status = now_at and to_status = p_to) then
    raise exception 'Order % cannot go from % to %', p_id, now_at, p_to;
  end if;
  update orders set status = p_to, updated_at = now(),
    review_reason = case when p_to = 'needs_review' then review_reason end,
    next_action_at = null
  where id = p_id;
end $$;

-- Closes an event. Errors are tried again twice, later each time. After that a person is asked to look.
create function finish_event(p_id bigint, p_error text) returns jsonb
language plpgsql security definer set search_path = takeed as $$
declare e inbox; o bigint; wait_s int := coalesce((select (value #>> '{}')::int from settings where key = 'retry_seconds'), 30);
begin
  select * into e from inbox where id = p_id for update;
  if p_error is null then
    update inbox set status = 'done', finished_at = now(), last_error = null where id = p_id;
  elsif e.attempts < 3 then
    update inbox set status = 'pending', last_error = left(p_error, 500), available_at = now() + make_interval(secs => wait_s * e.attempts) where id = p_id;
  else
    update inbox set status = 'failed', finished_at = now(), last_error = left(p_error, 500) where id = p_id;
    select coalesce((e.payload ->> 'order_id')::bigint,
      (select id from orders where shop_order_id = e.payload ->> 'shop_order_id'),
      (select x.id from orders x join customers c on c.id = x.customer_id where c.phone = e.lane order by x.created_at desc limit 1)) into o;
    if exists (select 1 from orders where id = o and status in ('new', 'awaiting_customer', 'confirmed')) then
      update inbox set handed_over = true where id = p_id;
      perform move_order(o, 'needs_review');
      update orders set review_reason = 'Something failed three times: ' || left(p_error, 200) where id = o;
      insert into order_events (order_id, actor, what, detail) values (o, 'system', 'Asked a person to look', jsonb_build_object('error', left(p_error, 500)));
    end if;
  end if;
  return '{"ok": true}';
end $$;

create function settings_json() returns jsonb
language sql stable security definer set search_path = takeed as $$ select coalesce(jsonb_object_agg(key, value), '{}') from settings $$;

create function order_json(p_id bigint) returns jsonb
language sql stable security definer set search_path = takeed as $$
  select to_jsonb(o) || jsonb_build_object('total', o.total::float8) from orders o where id = p_id
$$;

create function customer_json(p_id bigint) returns jsonb
language sql stable security definer set search_path = takeed as $$
  select to_jsonb(c) || jsonb_build_object(
    'open_orders', (select count(*) from orders o where o.customer_id = c.id and o.status in ('new', 'awaiting_customer', 'needs_review', 'confirmed')),
    'window_open', coalesce(c.last_wrote > now() - interval '24 hours', false))
  from customers c where id = p_id
$$;

create function context(p_order bigint, p_customer bigint) returns jsonb
language sql stable security definer set search_path = takeed as $$
  select jsonb_build_object('order', order_json(p_order), 'customer', customer_json(p_customer), 'settings', settings_json(), 'now', now())
$$;

-- Stores a new order once, however many times the shop sends it.
create function start_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = takeed as $$
declare c bigint; o bigint; twin text;
begin
  insert into customers (phone, name) values (p #>> '{customer,phone}', p #>> '{customer,name}')
  on conflict (phone) do update set name = excluded.name returning id into c;
  insert into orders (shop_order_id, customer_id, payment, total, currency, items, address_text, address)
  values (p ->> 'shop_order_id', c, p ->> 'payment', (p ->> 'total')::numeric, p ->> 'currency', p -> 'items', p ->> 'address_text', coalesce(p -> 'address', '{}'))
  on conflict (shop_order_id) do nothing returning id into o;
  if o is not null then
    insert into order_events (order_id, actor, what) values (o, 'shop', 'Order received');
  else
    select id into o from orders where shop_order_id = p ->> 'shop_order_id';
  end if;
  select shop_order_id into twin from orders x
  where x.customer_id = c and x.id < o and x.items = p -> 'items' and x.created_at > now() - interval '1 hour' and x.status not in ('cancelled', 'delivered', 'refused') limit 1;
  return context(o, c) || jsonb_build_object('event', p, 'twin', twin);
end $$;

-- Finds the order a customer is writing about: the one a button names, the one they replied to, or their only open one.
create function start_message(p jsonb) returns jsonb
language plpgsql security definer set search_path = takeed as $$
declare c customers; o bigint; open_ids bigint[];
begin
  select * into c from customers where phone = p ->> 'from';
  if c.id is null then return jsonb_build_object('event', p, 'order', null, 'customer', null, 'settings', settings_json(), 'now', now()); end if;
  update customers set last_wrote = now() where id = c.id;
  select array_agg(id order by id desc) into open_ids from orders where customer_id = c.id and status in ('awaiting_customer', 'needs_review', 'confirmed', 'shipped');
  select id into o from orders where id = nullif(p ->> 'button_order', '')::bigint and customer_id = c.id;
  if o is null then select order_id into o from messages where wa_id = p ->> 'reply_to' and customer_id = c.id; end if;
  if o is null and cardinality(open_ids) >= 1 then
    select coalesce((select id from orders where id = any (open_ids) and status = 'awaiting_customer' order by id desc limit 1), open_ids[1]) into o;
  end if;
  -- Someone who writes soon after their order ended still gets an answer.
  if o is null then select id into o from orders where customer_id = c.id and updated_at > now() - interval '30 days' order by id desc limit 1; end if;
  insert into messages (customer_id, order_id, direction, kind, body, wa_id, status)
  values (c.id, o, 'in', p ->> 'type', coalesce(p ->> 'text', ''), p ->> 'wa_id', 'received') on conflict (wa_id) do nothing;
  return context(o, c.id) || jsonb_build_object('event', p,
    'named', p ->> 'button_order' is not null or exists (select 1 from messages where wa_id = p ->> 'reply_to'),
    'waiting', (select count(*) from orders where customer_id = c.id and status = 'awaiting_customer'));
end $$;

create function start_action(p jsonb) returns jsonb
language sql security definer set search_path = takeed as $$
  select context(o.id, o.customer_id) || jsonb_build_object('event', p) from orders o
  where o.id = (p ->> 'order_id')::bigint or o.tracking = p ->> 'tracking'
$$;

-- Carries out a decision in one transaction: the order's status, its fields, the customer's record and the audit trail.
create function apply_decision(p jsonb) returns jsonb
language plpgsql security definer set search_path = takeed as $$
declare o orders; s jsonb := coalesce(p -> 'set', '{}'); before jsonb;
begin
  if p ->> 'event_id' is not null then
    select decision into before from inbox where id = (p ->> 'event_id')::bigint for update;
    if before is not null then
      return (select context(x.id, x.customer_id) from orders x where x.id = (p ->> 'order_id')::bigint) || jsonb_build_object('decision', before);
    end if;
    update inbox set decision = p where id = (p ->> 'event_id')::bigint;
  end if;
  select * into o from orders where id = (p ->> 'order_id')::bigint for update;
  if o.id is null then raise exception 'Order % does not exist', p ->> 'order_id'; end if;
  if (p ->> 'skip')::boolean then return context(o.id, o.customer_id) || jsonb_build_object('decision', p); end if;
  if p ->> 'to' is not null then perform move_order(o.id, (p ->> 'to')::order_status); end if;
  update orders set
    address         = coalesce(s -> 'address', address),
    address_missing = case when s ? 'address_missing' then array(select jsonb_array_elements_text(s -> 'address_missing')) else address_missing end,
    risk_score      = coalesce((s ->> 'risk_score')::int, risk_score),
    risk_band       = coalesce(s ->> 'risk_band', risk_band),
    risk_reasons    = coalesce(s -> 'risk_reasons', risk_reasons),
    customer_ok     = coalesce((s ->> 'customer_ok')::boolean, customer_ok),
    asked           = coalesce(s ->> 'asked', asked),
    unclear_replies = coalesce((s ->> 'unclear_replies')::int, unclear_replies),
    reminders       = coalesce((s ->> 'reminders')::int, reminders),
    ship_attempts   = coalesce((s ->> 'ship_attempts')::int, ship_attempts),
    deliver_on      = coalesce((s ->> 'deliver_on')::date, deliver_on),
    review_reason   = coalesce(s ->> 'review_reason', review_reason),
    tracking        = coalesce(s ->> 'tracking', tracking),
    next_action_at  = case when s ? 'next_action_at' then (s ->> 'next_action_at')::timestamptz else next_action_at end,
    updated_at      = now()
  where id = o.id;
  update customers set
    opted_out = coalesce((p #>> '{customer,opted_out}')::boolean, opted_out),
    language  = coalesce(p #>> '{customer,language}', language),
    delivered = delivered + coalesce((p #>> '{customer,delivered}')::int, 0),
    refused   = refused + coalesce((p #>> '{customer,refused}')::int, 0)
  where id = o.customer_id;
  if p -> 'reading' is not null then update messages set reading = p -> 'reading' where wa_id = p ->> 'wa_id'; end if;
  insert into order_events (order_id, actor, what, detail)
  values (o.id, coalesce(p ->> 'actor', 'system'), p ->> 'note', jsonb_strip_nulls(jsonb_build_object('from', o.status, 'to', p ->> 'to', 'reading', p -> 'reading', 'reason', s ->> 'review_reason')));
  return context(o.id, o.customer_id) || jsonb_build_object('decision', p);
end $$;

-- Reserves a message before it is sent, so that a retry never sends it twice.
create function queue_message(p jsonb) returns jsonb
language plpgsql security definer set search_path = takeed as $$
declare m messages; c customers;
begin
  select * into c from customers where phone = p ->> 'to';
  insert into messages (customer_id, order_id, direction, kind, body, dedupe_key)
  values (c.id, (p ->> 'order_id')::bigint, 'out', p ->> 'key', p ->> 'body', p ->> 'dedupe')
  on conflict (dedupe_key) do update set status = messages.status returning * into m;
  return p || jsonb_build_object('message_id', m.id, 'send', m.wa_id is null and not c.opted_out);
end $$;

create function message_sent(p_id bigint, p_wa_id text) returns jsonb
language plpgsql security definer set search_path = takeed as $$
begin
  update messages set wa_id = p_wa_id, status = 'sent' where id = p_id;
  return '{"ok": true}';
end $$;

-- Delivery receipts can arrive out of order, so a status never goes backwards.
create function message_status(p jsonb) returns jsonb
language plpgsql security definer set search_path = takeed as $$
declare m messages; rank text[] := array['queued', 'sent', 'delivered', 'read'];
begin
  select * into m from messages where wa_id = p ->> 'wa_id' for update;
  if m.id is null then return '{"known": false}'; end if;
  if p ->> 'status' = 'failed' then
    update messages set status = 'failed' where id = m.id;
    if exists (select 1 from orders where id = m.order_id and status = 'awaiting_customer') then
      perform move_order(m.order_id, 'needs_review');
      update orders set review_reason = 'WhatsApp could not deliver the message. Call the customer.' where id = m.order_id;
      insert into order_events (order_id, actor, what, detail) values (m.order_id, 'whatsapp', 'Message not delivered', p);
    end if;
  elsif array_position(rank, p ->> 'status') > coalesce(array_position(rank, m.status), 9) then
    update messages set status = p ->> 'status' where id = m.id;
  end if;
  return '{"known": true}';
end $$;

create function record_error(p jsonb) returns jsonb
language sql security definer set search_path = takeed as $$
  insert into workflow_errors (workflow, node, message) values (coalesce(p ->> 'workflow', '?'), p ->> 'node', left(coalesce(p ->> 'message', '?'), 500)) returning '{"ok": true}'::jsonb
$$;

-- Removes names, phone numbers, addresses and message texts from orders that ended long ago.
create function forget_old_customers(p_days int) returns int
language plpgsql security definer set search_path = takeed as $$
declare n int; ids bigint[];
begin
  select array_agg(c.id) into ids from customers c
  where c.name <> 'Removed' and c.created_at < now() - make_interval(days => p_days)
    and not exists (select 1 from orders o where o.customer_id = c.id and (o.updated_at > now() - make_interval(days => p_days) or o.status not in ('delivered', 'refused', 'cancelled')));
  delete from inbox where status in ('done', 'failed') and (finished_at < now() - interval '30 days' or lane in (select phone from customers where id = any (ids)));
  update messages set body = '', reading = null where customer_id = any (ids);
  update orders set address = '{}', address_text = '' where customer_id = any (ids);
  update order_events set detail = '{}' where order_id in (select id from orders where customer_id = any (ids));
  update customers set name = 'Removed', phone = '+1000' || lpad(id::text, 9, '0') where id = any (ids);
  get diagnostics n = row_count;
  return n;
end $$;
