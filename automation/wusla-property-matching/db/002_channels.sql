alter table chats add column phone text unique;
alter table viewings alter column agent_id drop not null;
create index leads_open on leads (agent_id) where status in ('offered', 'accepted');
create index leads_phone on leads (phone, created_at);
