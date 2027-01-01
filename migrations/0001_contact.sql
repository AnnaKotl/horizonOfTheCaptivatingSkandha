-- The reservation itself consumes both quotas. No separate counter can drift.
CREATE TABLE contact_attempts (
  id TEXT PRIMARY KEY NOT NULL,
  fingerprint TEXT NOT NULL,
  source_tag TEXT NOT NULL,
  created_ms INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending', 'sent', 'failed', 'unknown'))
) STRICT;

CREATE INDEX contact_time ON contact_attempts(created_ms);
CREATE INDEX contact_source_time ON contact_attempts(source_tag, created_ms);
