-- One row per market day the log has looked at.
create table paper_runs (
  session_date date primary key,
  rules_version text not null,
  -- Stocks still unchecked for this day because their prices were unavailable.
  missing_symbols text[] not null default '{}',
  -- True when the day was missed and filled in from daily prices by a later run.
  checked_late boolean not null default false,
  recorded_at timestamptz not null default now()
);

create table paper_trades (
  id integer generated always as identity primary key,
  rules_version text not null,
  symbol text not null,
  setup_id text not null,
  signal_date date not null,
  recorded_at timestamptz not null default now(),
  -- True when the setup was found by a later run. Its option quote and earnings date are then unknown.
  recorded_late boolean not null default false,

  -- The card as it was shown. Never changed afterwards.
  display_name text not null,
  signal_close double precision not null,
  max_entry double precision not null,
  stop double precision not null,
  target double precision not null,
  sell_by date not null,
  checks jsonb not null,
  warnings text[] not null default '{}',
  next_earnings date,
  earnings_known boolean not null,
  option_idea jsonb,

  -- What happened next, in signal-day prices.
  status text not null default 'waiting' check (status in ('waiting', 'open', 'skipped', 'finished', 'unresolved')),
  reason text check (
    reason in ('above_limit', 'below_stop', 'stop', 'target', 'time', 'prices_missing', 'rules_changed')
  ),
  entry_date date,
  entry double precision,
  last_date date,
  last_close double precision,
  days_held integer not null default 0,
  exit_price double precision,
  -- The day the trade finished, was skipped, or was given up on.
  closed_on date,
  return_pct double precision,
  -- What just holding the stock earned in the same number of days. Null until the log is old enough to measure it.
  hold_pct double precision,
  -- First day with no usable price, while that blocks the trade.
  missing_day date,
  -- Today's price scale divided by the signal day's. Differs from 1 after a stock split.
  price_factor double precision not null default 1,

  unique (rules_version, symbol, setup_id, signal_date)
);

-- Real quotes for the suggested contract, taken after the close. A missing row means no usable quote was seen.
create table paper_option_quotes (
  trade_id integer not null references paper_trades (id) on delete cascade,
  session_date date not null,
  bid double precision not null,
  ask double precision not null,
  captured_at timestamptz not null default now(),
  primary key (trade_id, session_date)
);
