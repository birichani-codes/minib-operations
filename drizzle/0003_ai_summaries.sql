CREATE TABLE ai_settings (id INTEGER PRIMARY KEY CHECK(id=1), provider TEXT NOT NULL DEFAULT 'local', model TEXT NOT NULL DEFAULT '', enabled INTEGER NOT NULL DEFAULT 0);
INSERT INTO ai_settings(id) VALUES(1);
CREATE TABLE ai_summaries (id TEXT PRIMARY KEY, created_by TEXT NOT NULL, department TEXT NOT NULL, status TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0, document TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX ai_summary_owner ON ai_summaries(created_by,created_at);
CREATE TABLE ai_jobs (request_id TEXT NOT NULL, user_id TEXT NOT NULL, started_at TEXT NOT NULL, summary_id TEXT, PRIMARY KEY(request_id,user_id));
