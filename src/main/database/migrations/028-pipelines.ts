import type { SqliteDatabase } from '../connection'
import type { Migration } from '../migrate'

/** CI/CD pipelines (REC-029, ADR 0024): YAML, runs, per-step logs and deployed versions. */
export const migration028Pipelines: Migration = {
  version: 28,
  name: '028-pipelines',
  up(db: SqliteDatabase): void {
    db.exec(`
      CREATE TABLE pipelines (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        yaml TEXT NOT NULL,
        triggers_enabled INTEGER NOT NULL DEFAULT 0,
        secrets TEXT NOT NULL DEFAULT '{}',
        poll_last_commit TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pipeline_runs (
        id TEXT PRIMARY KEY,
        pipeline_id TEXT NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE,
        trigger TEXT NOT NULL,
        status TEXT NOT NULL,
        definition TEXT NOT NULL,
        inputs TEXT NOT NULL DEFAULT '{}',
        actor TEXT,
        error TEXT,
        started_at TEXT NOT NULL,
        finished_at TEXT
      );
      CREATE INDEX idx_pipeline_runs_pipeline ON pipeline_runs(pipeline_id, started_at DESC);
      CREATE TABLE pipeline_run_steps (
        run_id TEXT NOT NULL REFERENCES pipeline_runs(id) ON DELETE CASCADE,
        key TEXT NOT NULL,
        job_id TEXT NOT NULL,
        target TEXT NOT NULL,
        idx INTEGER NOT NULL,
        name TEXT NOT NULL,
        status TEXT NOT NULL,
        exit_code INTEGER,
        started_at TEXT,
        finished_at TEXT,
        log TEXT NOT NULL DEFAULT '',
        PRIMARY KEY (run_id, key)
      );
      -- Which tag/commit a git checkout on a server is on (REC-029).
      CREATE TABLE app_versions (
        id TEXT PRIMARY KEY,
        connection_id TEXT NOT NULL REFERENCES connections(id) ON DELETE CASCADE,
        label TEXT NOT NULL,
        path TEXT NOT NULL,
        ref TEXT,
        sha TEXT,
        branch TEXT,
        error TEXT,
        checked_at TEXT,
        checked_by TEXT,
        created_at TEXT NOT NULL,
        UNIQUE (connection_id, path)
      );
    `)
  }
}
