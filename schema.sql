create table if not exists jr_users(id uuid primary key, name text not null default '', preferences jsonb not null default '{}');
create table if not exists jr_groups(id uuid primary key, owner uuid references jr_users, name text not null);
create table if not exists jr_members(person uuid references jr_users, community uuid references jr_groups, primary key(person,community));
create table if not exists jr_shops(id uuid primary key, community uuid references jr_groups, data jsonb not null);
create table if not exists jr_runs(id uuid primary key, community uuid references jr_groups, organizer uuid references jr_users, deadline timestamptz not null, data jsonb not null);
create index if not exists jr_recent on jr_runs(community,deadline desc);
create table if not exists jr_events(id bigint generated always as identity primary key, run uuid references jr_runs, actor uuid references jr_users, ref text not null, previous text, status text not null, at timestamptz default now());

create table if not exists jr_zalo_links(
 owner uuid references jr_users(id), target text, code text unique, expires timestamptz,
 chat text, label text, confirmed boolean not null default false,
 primary key(owner,target)
);
create table if not exists jr_zalo_requests(
 run uuid references jr_runs(id), ref text, attempt int, state text not null,
 created timestamptz default now(), primary key(run,ref,attempt)
);
create table if not exists jr_zalo_inbox(
 digest text primary key, received timestamptz not null default now()
);

create table if not exists jr_attendance(
 run uuid references jr_runs(id), contact uuid, recipient text not null,
 code text unique not null, usual jsonb, state text not null default 'unknown',
 created timestamptz not null default now(),
 primary key(run,contact),unique(run,recipient)
);

create table if not exists jr_presence(
 recipient text primary key, person uuid unique references jr_users(id),
 until_at timestamptz, code_hash text unique, code_until timestamptz
);

create table if not exists jr_directory(
 id uuid primary key, community uuid not null references jr_groups(id),
 chat text unique not null, label text not null, usual jsonb not null default '{}'
);
