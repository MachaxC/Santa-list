// One-time copy of the old SQLite database (data/santa.db) into PostgreSQL.
// Usage: npm run import-sqlite [-- chemin/vers/santa.db]
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const file = process.argv[2] || join(root, 'data', 'santa.db');
const old = new DatabaseSync(file, { readOnly: true });
const db = await openDb();

// Parents before children, so the foreign keys are satisfied.
const tables = {
  groups: ['id', 'name', 'created_by', 'created_at'],
  lists: ['id', 'title', 'owner_name', 'owner_uid', 'created_at'],
  group_lists: ['group_id', 'list_id', 'added_at'],
  items: ['id', 'list_id', 'name', 'link', 'note', 'image', 'created_at'],
  claims: ['item_id', 'list_id', 'claimer_uid', 'claimer_name', 'created_at'],
};
const order = { items: ' ORDER BY created_at, rowid' }; // keeps the wishes in the same order

try {
  await db.transaction(async (client) => {
    for (const [table, cols] of Object.entries(tables)) {
      const rows = old.prepare(`SELECT ${cols.join(', ')} FROM ${table}${order[table] || ''}`).all();
      const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})
        ON CONFLICT DO NOTHING`;
      let added = 0;
      for (const r of rows) added += (await client.query(sql, cols.map((c) => r[c]))).rowCount;
      console.log(`${table} : ${added} / ${rows.length} importé(s)`);
    }
  });
} finally {
  await db.close();
}
