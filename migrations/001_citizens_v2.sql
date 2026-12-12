create table if not exists citizens (
  id text primary key,
  username text not null unique,
  password_hash text not null,
  display_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists citizen_sessions (
  token text primary key,
  citizen_id text not null references citizens(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists citizen_sessions_citizen_id_idx on citizen_sessions(citizen_id);
create index if not exists citizen_sessions_expires_at_idx on citizen_sessions(expires_at);

create table if not exists chat_messages (
  id text primary key,
  citizen_id text not null references citizens(id) on delete cascade,
  username text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_created_at_idx on chat_messages(created_at);

create table if not exists votes (
  id text primary key,
  title text not null,
  summary text not null default '',
  status text not null default 'open',
  created_by text not null,
  created_at timestamptz not null default now(),
  closes_at timestamptz
);

create table if not exists vote_options (
  id text primary key,
  vote_id text not null references votes(id) on delete cascade,
  label text not null,
  sort_order int not null default 0
);

create index if not exists vote_options_vote_id_idx on vote_options(vote_id);

create table if not exists vote_ballots (
  vote_id text not null references votes(id) on delete cascade,
  citizen_id text not null references citizens(id) on delete cascade,
  option_id text not null references vote_options(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (vote_id, citizen_id)
);

create index if not exists vote_ballots_option_id_idx on vote_ballots(option_id);
