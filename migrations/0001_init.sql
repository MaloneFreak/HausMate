CREATE TABLE houses (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  currency    TEXT NOT NULL,
  time_zone   TEXT NOT NULL,
  photo_mode  TEXT NOT NULL DEFAULT 'optional' CHECK (photo_mode IN ('off', 'optional', 'required')),
  party_rule  TEXT NOT NULL DEFAULT 'everyone' CHECK (party_rule IN ('everyone', 'majority')),
  version     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL
);

CREATE TABLE members (
  id        TEXT PRIMARY KEY,
  house_id  TEXT NOT NULL REFERENCES houses (id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  color     INTEGER NOT NULL,
  lang      TEXT NOT NULL,
  is_admin  INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL,
  left_at   TEXT
);
CREATE INDEX members_house ON members (house_id);

-- Only hashes are stored, so a leaked database does not let anyone sign in.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  member_id  TEXT NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);
CREATE INDEX sessions_member ON sessions (member_id);

CREATE TABLE device_codes (
  code_hash  TEXT PRIMARY KEY,
  member_id  TEXT NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

-- Cleaning and trash share one engine: a turn that rotates through people.
-- A chore without `every_n` has no calendar and is done "when it is full".
CREATE TABLE chores (
  id          TEXT PRIMARY KEY,
  house_id    TEXT NOT NULL REFERENCES houses (id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('clean', 'trash')),
  places      TEXT NOT NULL,            -- JSON array of labels, see shared/types.ts
  notes       TEXT NOT NULL DEFAULT '',
  every_n     INTEGER,
  every_unit  TEXT CHECK (every_unit IN ('day', 'week', 'month')),
  anchor_date TEXT,                     -- first due date; later ones are counted from it
  due_date    TEXT,
  everyone    INTEGER NOT NULL DEFAULT 1, -- new roommates join the rotation by themselves
  assignee_id TEXT REFERENCES members (id),
  turn        INTEGER NOT NULL DEFAULT 1, -- grows with every completion, stops double taps
  created_at  TEXT NOT NULL,
  archived_at TEXT
);
CREATE INDEX chores_house ON chores (house_id);

CREATE TABLE chore_rotation (
  chore_id  TEXT NOT NULL REFERENCES chores (id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  PRIMARY KEY (chore_id, member_id)
);

CREATE TABLE photos (
  id         TEXT PRIMARY KEY,
  house_id   TEXT NOT NULL REFERENCES houses (id) ON DELETE CASCADE,
  member_id  TEXT NOT NULL REFERENCES members (id),
  mime       TEXT NOT NULL,
  bytes      BLOB NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX photos_created ON photos (created_at);
CREATE INDEX photos_house ON photos (house_id);

CREATE TABLE completions (
  id           TEXT PRIMARY KEY,
  house_id     TEXT NOT NULL REFERENCES houses (id) ON DELETE CASCADE,
  chore_id     TEXT NOT NULL REFERENCES chores (id) ON DELETE CASCADE,
  turn         INTEGER NOT NULL,
  member_id    TEXT NOT NULL REFERENCES members (id), -- who did it
  assignee_id  TEXT REFERENCES members (id),          -- whose turn it was
  due_date     TEXT,
  done_at      TEXT NOT NULL,
  photo_id     TEXT REFERENCES photos (id) ON DELETE SET NULL,
  note         TEXT NOT NULL DEFAULT '',
  confirmed_by TEXT REFERENCES members (id),
  reopened_by  TEXT REFERENCES members (id)
);
CREATE INDEX completions_house ON completions (house_id, done_at);
-- Two people tapping "done" at the same moment: the second one is refused.
CREATE UNIQUE INDEX completions_turn ON completions (chore_id, turn);
CREATE INDEX completions_photo ON completions (photo_id);

CREATE TABLE items (
  id          TEXT PRIMARY KEY,
  house_id    TEXT NOT NULL REFERENCES houses (id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  needed      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL,
  archived_at TEXT
);
CREATE INDEX items_house ON items (house_id);

CREATE TABLE expenses (
  id         TEXT PRIMARY KEY,
  house_id   TEXT NOT NULL REFERENCES houses (id) ON DELETE CASCADE,
  item_id    TEXT REFERENCES items (id) ON DELETE SET NULL,
  title      TEXT NOT NULL,
  cents      INTEGER NOT NULL CHECK (cents > 0),
  paid_by    TEXT NOT NULL REFERENCES members (id),
  created_by TEXT NOT NULL REFERENCES members (id),
  spent_on   TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX expenses_house ON expenses (house_id, created_at);

CREATE TABLE expense_shares (
  expense_id TEXT NOT NULL REFERENCES expenses (id) ON DELETE CASCADE,
  member_id  TEXT NOT NULL REFERENCES members (id),
  cents      INTEGER NOT NULL,
  PRIMARY KEY (expense_id, member_id)
);

CREATE TABLE settlements (
  id         TEXT PRIMARY KEY,
  house_id   TEXT NOT NULL REFERENCES houses (id) ON DELETE CASCADE,
  from_id    TEXT NOT NULL REFERENCES members (id),
  to_id      TEXT NOT NULL REFERENCES members (id),
  cents      INTEGER NOT NULL CHECK (cents > 0),
  created_by TEXT NOT NULL REFERENCES members (id),
  created_at TEXT NOT NULL
);
CREATE INDEX settlements_house ON settlements (house_id, created_at);

CREATE TABLE parties (
  id           TEXT PRIMARY KEY,
  house_id     TEXT NOT NULL REFERENCES houses (id) ON DELETE CASCADE,
  host_id      TEXT NOT NULL REFERENCES members (id),
  title        TEXT NOT NULL,
  starts_at    TEXT NOT NULL,           -- local house time, YYYY-MM-DDTHH:MM
  ends_at      TEXT NOT NULL,
  guests       INTEGER NOT NULL,
  note         TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL,
  cancelled_at TEXT
);
CREATE INDEX parties_house ON parties (house_id, starts_at);

CREATE TABLE party_votes (
  party_id  TEXT NOT NULL REFERENCES parties (id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES members (id),
  approve   INTEGER NOT NULL,
  comment   TEXT NOT NULL DEFAULT '',
  voted_at  TEXT NOT NULL,
  PRIMARY KEY (party_id, member_id)
);

CREATE TABLE events (
  id         INTEGER PRIMARY KEY,
  house_id   TEXT NOT NULL REFERENCES houses (id) ON DELETE CASCADE,
  actor_id   TEXT REFERENCES members (id),
  type       TEXT NOT NULL,
  data       TEXT NOT NULL,             -- JSON; the app words it in the reader's language
  created_at TEXT NOT NULL
);
CREATE INDEX events_house ON events (house_id, id);
CREATE INDEX events_created ON events (created_at);
