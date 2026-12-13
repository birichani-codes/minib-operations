CREATE TABLE staff_role_grants (user_id TEXT NOT NULL, role TEXT NOT NULL CHECK(role='manager'), PRIMARY KEY(user_id,role));
--> statement-breakpoint
CREATE TABLE staff_notifications (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, record_id TEXT NOT NULL, title TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT);
--> statement-breakpoint
CREATE INDEX notifications_owner ON staff_notifications(user_id,created_at);
--> statement-breakpoint
CREATE TABLE report_comments (id TEXT PRIMARY KEY, report_id TEXT NOT NULL, author_id TEXT NOT NULL, author_name TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE access_requests (id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, created_by TEXT NOT NULL, creator_name TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE request_messages (id TEXT PRIMARY KEY, request_id TEXT NOT NULL, author_id TEXT NOT NULL, author_name TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL);
