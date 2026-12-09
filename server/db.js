import pg from 'pg';

export const SCHEMA = `
  CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at BIGINT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS lists (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    owner_uid TEXT NOT NULL,
    created_at BIGINT NOT NULL
  );

  -- A list can be shown in several families.
  CREATE TABLE IF NOT EXISTS group_lists (
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    added_at BIGINT NOT NULL,
    PRIMARY KEY (group_id, list_id)
  );
  CREATE INDEX IF NOT EXISTS group_lists_by_list ON group_lists(list_id);

  CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    -- Keeps wishes in the order they were added, even within the same millisecond.
    seq BIGINT GENERATED ALWAYS AS IDENTITY,
    list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    link TEXT,
    note TEXT,
    image TEXT,
    created_at BIGINT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS items_by_list ON items(list_id, created_at, seq);

  -- One claim per item: the primary key makes "first one wins" atomic.
  CREATE TABLE IF NOT EXISTS claims (
    item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
    list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    claimer_uid TEXT NOT NULL,
    claimer_name TEXT NOT NULL,
    created_at BIGINT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS claims_by_list ON claims(list_id);
`;

/**
 * Connects to PostgreSQL and creates the tables if needed.
 * Without a URL, the standard PGHOST / PGUSER / PGPASSWORD / PGDATABASE variables are used.
 * Returns { query(sql, params) -> { rows, rowCount }, transaction(fn), close() }.
 */
export async function openDb(url = process.env.DATABASE_URL) {
  const pool = new pg.Pool(url ? { connectionString: url } : {});
  pool.on('error', (e) => console.error('PostgreSQL :', e.message));
  await pool.query(SCHEMA);
  return {
    query: (sql, params) => pool.query(sql, params),
    /** Runs fn(client) on one connection, all or nothing. */
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}
