alter table citizens
  add column if not exists status text not null default 'pending';

alter table citizens
  add column if not exists application_note text not null default '';

-- One-time backfill: accounts created before the apply flow stay full citizens.
-- New applications insert as pending after this migration has run.
update citizens set status = 'approved' where status = 'pending';

create index if not exists citizens_status_idx on citizens(status);
