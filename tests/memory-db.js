// A real PostgreSQL running in memory (PGlite), with the same interface as server/db.js.
import { PGlite } from '@electric-sql/pglite';
import { SCHEMA } from '../server/db.js';

export async function openMemoryDb() {
  const pg = new PGlite();
  await pg.exec(SCHEMA);
  const query = async (sql, params = []) => {
    if (!params.length) {
      const results = await pg.exec(sql); // allows several statements
      const last = results.at(-1);
      return { rows: last?.rows ?? [], rowCount: last?.affectedRows ?? 0 };
    }
    const r = await pg.query(sql, params);
    return { rows: r.rows, rowCount: r.affectedRows ?? 0 };
  };
  return {
    query,
    transaction: (fn) => pg.transaction((tx) => fn({ query: async (sql, params) => {
      const r = await tx.query(sql, params);
      return { rows: r.rows, rowCount: r.affectedRows ?? 0 };
    } })),
    close: () => pg.close(),
  };
}
