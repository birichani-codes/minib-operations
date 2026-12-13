CREATE TABLE security_monthly (id TEXT PRIMARY KEY, month TEXT NOT NULL, version INTEGER NOT NULL, status TEXT NOT NULL, created_by TEXT NOT NULL, preparer_name TEXT NOT NULL, commentary TEXT NOT NULL, snapshot TEXT NOT NULL, history TEXT NOT NULL, review_note TEXT NOT NULL DEFAULT '', approved_by TEXT, approver_name TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, submitted_at TEXT, approved_at TEXT, revision INTEGER NOT NULL DEFAULT 0, UNIQUE(month,version));
--> statement-breakpoint
CREATE INDEX monthly_period ON security_monthly(month,version);
