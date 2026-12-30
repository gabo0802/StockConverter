-- What each person has already been emailed, so running the job twice never sends the same news twice.
create table trade_emails (
  trade_id integer not null references paper_trades (id) on delete cascade,
  kind text not null check (kind in ('new', 'due', 'ended')),
  recipient text not null,
  sent_at timestamptz not null default now(),
  primary key (trade_id, kind, recipient)
);
