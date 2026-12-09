// Empties every table. Works even while the server is running.
import { openDb } from './db.js';

const db = await openDb();
await db.query('TRUNCATE claims, items, group_lists, lists, groups');
await db.close();
console.log('Données effacées');
