import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDb } from './db.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.PORT) || 3000;

let db;
try {
  db = await openDb();
} catch (e) {
  console.error(`Impossible de se connecter à PostgreSQL : ${e.message}`);
  console.error('Vérifie DATABASE_URL dans le fichier .env (voir README.md).');
  process.exit(1);
}
createApp({ db, staticDir: join(root, 'dist') }).listen(port, '0.0.0.0', () => {
  console.log(`🎅 Serveur prêt sur http://localhost:${port}`);
});
