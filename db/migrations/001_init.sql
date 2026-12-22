-- Mavrillion schema. Migrations are applied in file-name order by `npm run db:migrate`.
-- Never edit a migration that has been applied; add a new numbered file.

-- A published question is never edited in place: changed content becomes a new version,
-- so a day that has been played keeps exactly what its players saw.
create table questions (
  id          text    not null,
  version     integer not null check (version > 0),
  category    text    not null,
  prompt      text    not null,
  source      text    not null,
  approved_on date    not null,
  primary key (id, version)
);

create table answers (
  question_id      text    not null,
  question_version integer not null,
  id               text    not null,
  position         integer not null,
  label            text    not null,
  tier             text    not null check (tier in
                     ('common', 'familiar', 'uncommon', 'rare', 'exceptional', 'mavrillion')),
  -- Frozen at publication, so later tuning cannot change a day already played.
  points           integer not null check (points between 0 and 100),
  aliases          text[]  not null default '{}',
  primary key (question_id, question_version, id),
  foreign key (question_id, question_version) references questions (id, version)
);

-- One row per Arlington calendar date.
create table daily_challenges (
  challenge_date date        primary key,
  published_at   timestamptz not null default now()
);

create table challenge_questions (
  challenge_date   date    not null references daily_challenges on delete cascade,
  position         integer not null check (position between 0 and 6),
  question_id      text    not null,
  question_version integer not null,
  primary key (challenge_date, position),
  unique (challenge_date, question_id),
  foreign key (question_id, question_version) references questions (id, version)
);

create table guest_runs (
  id               uuid        primary key default gen_random_uuid(),
  -- SHA-256 of the random cookie value. The cookie itself is never stored.
  guest_hash       text        not null,
  challenge_date   date        not null references daily_challenges,
  current_round    integer     not null default 0 check (current_round between 0 and 7),
  round_started_at timestamptz,
  attempts         integer     not null default 0,
  total            integer     not null default 0 check (total between 0 and 700),
  created_at       timestamptz not null default now(),
  completed_at     timestamptz,
  -- One official run per browser per day.
  unique (guest_hash, challenge_date)
);
create index guest_runs_percentile on guest_runs (challenge_date, total)
  where completed_at is not null;

create table round_results (
  run_id    uuid        not null references guest_runs on delete cascade,
  round     integer     not null check (round between 0 and 6),
  outcome   text        not null check (outcome in ('accepted', 'timeout', 'skip')),
  answer_id text,
  points    integer     not null check (points between 0 and 100),
  ended_at  timestamptz not null default now(),
  primary key (run_id, round)
);

-- Rejected guesses, counted for review. Deliberately not linked to a run or a browser.
create table unmatched_answers (
  question_id      text    not null,
  question_version integer not null,
  normalized       text    not null,
  times            integer not null default 1,
  primary key (question_id, question_version, normalized),
  foreign key (question_id, question_version) references questions (id, version)
);

-- Row level security with no policies: Supabase's public API can read and write nothing.
-- The game server connects as the table owner, which is not subject to these rules.
alter table questions           enable row level security;
alter table answers             enable row level security;
alter table daily_challenges    enable row level security;
alter table challenge_questions enable row level security;
alter table guest_runs          enable row level security;
alter table round_results       enable row level security;
alter table unmatched_answers   enable row level security;
