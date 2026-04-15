export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!process.env.DATABASE_URL) {
    console.warn("[copable] DATABASE_URL not set; skipping migrations");
    return;
  }
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS projects (
        id text PRIMARY KEY,
        name text NOT NULL,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS files (
        id text PRIMARY KEY,
        project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        path text NOT NULL,
        content text NOT NULL DEFAULT '',
        updated_at timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS files_project_idx ON files (project_id, path);
      CREATE TABLE IF NOT EXISTS messages (
        id text PRIMARY KEY,
        project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        role text NOT NULL,
        content jsonb NOT NULL,
        created_at timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS messages_project_idx ON messages (project_id, created_at);
    `);
    console.log("[copable] migrations applied");
  } catch (err) {
    console.error("[copable] migration failed", err);
  } finally {
    await pool.end();
  }
}
