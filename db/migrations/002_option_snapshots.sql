-- One row per stock per trading day. error is null once everything for that day was saved.
create table option_days (
  symbol text not null,
  day date not null,
  stock_price real,
  previous_close real,
  volatility_20 real,
  volatility_60 real,
  volatility_252 real,
  next_earnings date,
  quoted_at timestamptz,
  error text,
  primary key (symbol, day)
);

create table option_contracts (
  id integer generated always as identity primary key,
  contract_symbol text not null unique,
  symbol text not null,
  expiration date not null,
  strike real not null,
  first_day date not null,
  follow_until date not null
);

-- A null bid or ask means the market showed none. All nulls means Yahoo no longer listed the contract.
create table option_quotes (
  contract_id integer not null references option_contracts (id),
  day date not null,
  stock_price real not null,
  bid real,
  ask real,
  open_interest integer,
  volume integer,
  implied_volatility real,
  primary key (contract_id, day)
);
