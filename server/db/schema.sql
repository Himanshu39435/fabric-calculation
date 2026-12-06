CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  username      TEXT NOT NULL,
  mobile        TEXT,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('owner','employee')),
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_requested_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS users_username_uq ON users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_mobile_uq ON users (mobile) WHERE mobile IS NOT NULL;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS login_history (
  id          BIGSERIAL PRIMARY KEY,
  user_id     INT REFERENCES users(id) ON DELETE SET NULL,
  identifier  TEXT NOT NULL,
  success     BOOLEAN NOT NULL,
  reason      TEXT NOT NULL,
  ip          TEXT,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_history_time_idx ON login_history (created_at DESC);
CREATE INDEX IF NOT EXISTS login_history_user_idx ON login_history (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS designs (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  code        TEXT NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS designs_code_uq ON designs (lower(code));

CREATE TABLE IF NOT EXISTS design_sizes (
  id             SERIAL PRIMARY KEY,
  design_id      INT NOT NULL REFERENCES designs(id) ON DELETE CASCADE,
  size           TEXT NOT NULL,
  ratio          NUMERIC(10,2) NOT NULL CHECK (ratio > 0),
  meters_per_pc  NUMERIC(8,2)  NOT NULL CHECK (meters_per_pc > 0),
  sort_order     INT NOT NULL DEFAULT 0,
  UNIQUE (design_id, size)
);

CREATE TABLE IF NOT EXISTS fabric_issues (
  id           SERIAL PRIMARY KEY,
  employee_id  INT NOT NULL REFERENCES users(id),
  design_id    INT NOT NULL REFERENCES designs(id),
  meters       NUMERIC(12,2) NOT NULL CHECK (meters > 0),
  target_pcs   INT NOT NULL CHECK (target_pcs > 0),
  used_meters  NUMERIC(12,2) NOT NULL,
  issue_date   DATE NOT NULL,
  note         TEXT,
  created_by   INT NOT NULL REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE fabric_issues ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE fabric_issues ADD COLUMN IF NOT EXISTS deleted_by INT REFERENCES users(id);
CREATE INDEX IF NOT EXISTS issues_employee_idx ON fabric_issues (employee_id, issue_date DESC);
CREATE INDEX IF NOT EXISTS issues_design_idx ON fabric_issues (design_id, issue_date DESC);
CREATE INDEX IF NOT EXISTS issues_date_idx ON fabric_issues (issue_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS issues_deleted_idx ON fabric_issues (deleted_at) WHERE deleted_at IS NOT NULL;

-- Snapshot of ratio and meters at issue time, so later design edits never change old targets.
CREATE TABLE IF NOT EXISTS issue_items (
  id             SERIAL PRIMARY KEY,
  issue_id       INT NOT NULL REFERENCES fabric_issues(id) ON DELETE CASCADE,
  size           TEXT NOT NULL,
  ratio          NUMERIC(10,2) NOT NULL,
  meters_per_pc  NUMERIC(8,2)  NOT NULL,
  target_pcs     INT NOT NULL CHECK (target_pcs >= 0),
  completed_pcs  INT NOT NULL DEFAULT 0,
  sort_order     INT NOT NULL DEFAULT 0,
  CHECK (completed_pcs >= 0 AND completed_pcs <= target_pcs)
);
CREATE INDEX IF NOT EXISTS issue_items_issue_idx ON issue_items (issue_id);

CREATE TABLE IF NOT EXISTS production_entries (
  id          BIGSERIAL PRIMARY KEY,
  item_id     INT NOT NULL REFERENCES issue_items(id) ON DELETE CASCADE,
  employee_id INT NOT NULL REFERENCES users(id),
  pcs         INT NOT NULL CHECK (pcs > 0),
  work_date   DATE NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE production_entries ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE production_entries ADD COLUMN IF NOT EXISTS deleted_by INT REFERENCES users(id);
CREATE INDEX IF NOT EXISTS production_employee_idx ON production_entries (employee_id, work_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS production_date_idx ON production_entries (work_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS production_item_idx ON production_entries (item_id);
CREATE INDEX IF NOT EXISTS production_deleted_idx ON production_entries (deleted_at) WHERE deleted_at IS NOT NULL;

-- Default designs (inserted only on an empty database)
DO $$
DECLARE flex INT; silk INT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM designs) THEN
    INSERT INTO designs (name, code) VALUES ('Flex Pant','FLEX') RETURNING id INTO flex;
    INSERT INTO designs (name, code) VALUES ('Silk Pant D-2033','D-2033') RETURNING id INTO silk;
    INSERT INTO design_sizes (design_id,size,ratio,meters_per_pc,sort_order) VALUES
      (flex,'M',10,2,1),(flex,'L',15,2,2),(flex,'XL',25,2,3),(flex,'XXL',15,2,4),
      (flex,'3XL',15,2,5),(flex,'4XL',10,2,6),(flex,'5XL',10,2,7),
      (silk,'L',15,2,1),(silk,'XL',25,2,2),(silk,'XXL',20,2,3),(silk,'3XL',20,2,4),
      (silk,'4XL',10,2,5),(silk,'5XL',10,2,6);
  END IF;
END $$;
