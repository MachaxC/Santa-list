import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const MAX_BODY = 2_000_000; // photos are ~300 KB data URLs
const MAX_GROUPS_PER_LIST = 20;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => { throw new HttpError(status, message); };

const newId = () => randomBytes(15).toString('base64url');

/**
 * Each browser keeps a secret random token. Its hash is the public user id:
 * it can be shown to others (ownerUid, claimerUid) without letting them impersonate.
 */
function uidOf(req) {
  const token = req.headers['x-user-token'];
  if (typeof token !== 'string' || token.length < 16 || token.length > 200) fail(401, 'Utilisateur inconnu');
  return createHash('sha256').update(token).digest('hex').slice(0, 24);
}

function str(v, max, field) {
  if (typeof v !== 'string' || !v.trim() || v.length > max) fail(400, `Champ invalide : ${field}`);
  return v.trim();
}
function optStr(v, max, field) {
  if (v == null || v === '') return null;
  if (typeof v !== 'string' || v.length > max) fail(400, `Champ invalide : ${field}`);
  return v.trim() || null;
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) fail(413, 'Requête trop grosse');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return fail(400, 'JSON invalide');
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.txt': 'text/plain',
};

export function createApp({ db, staticDir = null }) {
  // ---- live updates (Server-Sent Events) ----
  const channels = new Map(); // "list:<id>" | "group:<id>" -> Set<res>
  function subscribe(channel, res) {
    if (!channels.has(channel)) channels.set(channel, new Set());
    channels.get(channel).add(res);
    return () => {
      const set = channels.get(channel);
      set?.delete(res);
      if (set?.size === 0) channels.delete(channel);
    };
  }
  function notify(...chans) {
    for (const c of chans) for (const res of channels.get(c) || []) res.write('data: change\n\n');
  }
  // ---- data helpers ----
  const rows = async (sql, params) => (await db.query(sql, params)).rows;
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];
  const run = async (sql, params) => (await db.query(sql, params)).rowCount;

  const groupIdsOf = async (listId) =>
    (await rows('SELECT group_id FROM group_lists WHERE list_id = $1', [listId])).map((r) => r.group_id);
  const getList = (id) => one('SELECT * FROM lists WHERE id = $1', [id]);
  const getGroup = (id) => one('SELECT * FROM groups WHERE id = $1', [id]);
  async function listOrFail(id) { return (await getList(id)) || fail(404, 'Cette liste n’existe pas.'); }
  async function groupOrFail(id) { return (await getGroup(id)) || fail(404, 'Cette famille n’existe pas.'); }
  async function ownedList(id, uid) {
    const list = await listOrFail(id);
    if (list.owner_uid !== uid) fail(403, 'Ce n’est pas ta liste.');
    return list;
  }
  const listJson = async (l) => ({
    id: l.id, title: l.title, ownerName: l.owner_name, ownerUid: l.owner_uid, groupIds: await groupIdsOf(l.id),
  });
  const itemJson = (i) => ({
    id: i.id, name: i.name, link: i.link, note: i.note, image: i.image, createdAt: Number(i.created_at),
  });
  function cleanItem(b) {
    return {
      name: str(b.name, 200, 'name'),
      link: optStr(b.link, 2000, 'link'),
      note: optStr(b.note, 1000, 'note'),
      image: optStr(b.image, 900_000, 'image'),
    };
  }
  async function addToGroup(list, groupId) {
    await groupOrFail(groupId);
    const { n } = await one('SELECT COUNT(*)::int AS n FROM group_lists WHERE list_id = $1', [list.id]);
    if (n >= MAX_GROUPS_PER_LIST) fail(400, 'Trop de familles pour cette liste.');
    await run(`INSERT INTO group_lists (group_id, list_id, added_at) VALUES ($1, $2, $3)
      ON CONFLICT DO NOTHING`, [groupId, list.id, Date.now()]);
    notify(`group:${groupId}`, `list:${list.id}`);
  }

  // ---- routes ----
  const routes = [];
  const route = (method, path, handler) => {
    const keys = [];
    const re = new RegExp(`^${path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([\\w-]+)'; })}$`);
    routes.push({ method, re, keys, handler });
  };

  route('GET', '/api/me', ({ uid }) => ({ uid }));

  // Families
  route('POST', '/api/groups', async ({ uid, body }) => {
    const group = { id: newId(), name: str(body.name, 100, 'name') };
    await run('INSERT INTO groups (id, name, created_by, created_at) VALUES ($1, $2, $3, $4)',
      [group.id, group.name, uid, Date.now()]);
    return { ...group, createdBy: uid };
  });
  route('GET', '/api/groups/:groupId', async ({ p }) => {
    const g = await groupOrFail(p.groupId);
    return { id: g.id, name: g.name, createdBy: g.created_by };
  });
  route('PUT', '/api/groups/:groupId', async ({ uid, p, body }) => {
    const g = await groupOrFail(p.groupId);
    if (g.created_by !== uid) fail(403, 'Seule la personne qui a créé la famille peut la renommer.');
    const name = str(body.name, 100, 'name');
    await run('UPDATE groups SET name = $1 WHERE id = $2', [name, g.id]);
    notify(`group:${g.id}`);
    return { id: g.id, name, createdBy: g.created_by };
  });
  route('DELETE', '/api/groups/:groupId', async ({ uid, p }) => {
    const g = await groupOrFail(p.groupId);
    if (g.created_by !== uid) fail(403, 'Seule la personne qui a créé la famille peut la supprimer.');
    const listIds = (await rows('SELECT list_id FROM group_lists WHERE group_id = $1', [g.id])).map((r) => r.list_id);
    await run('DELETE FROM groups WHERE id = $1', [g.id]); // the lists themselves are kept
    notify(`group:${g.id}`, ...listIds.map((id) => `list:${id}`));
    return { ok: true };
  });
  route('GET', '/api/groups/:groupId/lists', async ({ p }) => {
    await groupOrFail(p.groupId);
    return rows(`
      SELECT l.id, l.title, l.owner_name AS "ownerName", l.owner_uid AS "ownerUid"
      FROM group_lists gl JOIN lists l ON l.id = gl.list_id
      WHERE gl.group_id = $1 ORDER BY lower(l.owner_name), l.owner_name`, [p.groupId]);
  });
  route('PUT', '/api/groups/:groupId/lists/:listId', async ({ uid, p }) => {
    await addToGroup(await ownedList(p.listId, uid), p.groupId);
    return { ok: true };
  });
  route('DELETE', '/api/groups/:groupId/lists/:listId', async ({ uid, p }) => {
    await ownedList(p.listId, uid);
    await run('DELETE FROM group_lists WHERE group_id = $1 AND list_id = $2', [p.groupId, p.listId]);
    notify(`group:${p.groupId}`, `list:${p.listId}`);
    return { ok: true };
  });

  // Lists
  route('POST', '/api/lists', async ({ uid, body }) => {
    const list = { id: newId(), title: str(body.title, 100, 'title'), ownerName: str(body.ownerName, 60, 'ownerName') };
    if (body.groupId) await groupOrFail(body.groupId);
    const row = await one(`INSERT INTO lists (id, title, owner_name, owner_uid, created_at)
      VALUES ($1, $2, $3, $4, $5) RETURNING *`, [list.id, list.title, list.ownerName, uid, Date.now()]);
    if (body.groupId) await addToGroup(row, body.groupId);
    return listJson(row);
  });
  route('GET', '/api/lists/:listId', async ({ p }) => listJson(await listOrFail(p.listId)));
  route('DELETE', '/api/lists/:listId', async ({ uid, p }) => {
    await ownedList(p.listId, uid);
    const groups = (await groupIdsOf(p.listId)).map((id) => `group:${id}`);
    await run('DELETE FROM lists WHERE id = $1', [p.listId]); // cascades to items, claims, families
    notify(`list:${p.listId}`, ...groups);
    return { ok: true };
  });

  // Wishes: everyone can see them, only the owner can change them.
  route('GET', '/api/lists/:listId/items', async ({ p }) => {
    await listOrFail(p.listId);
    return (await rows('SELECT * FROM items WHERE list_id = $1 ORDER BY created_at, seq', [p.listId])).map(itemJson);
  });
  route('POST', '/api/lists/:listId/items', async ({ uid, p, body }) => {
    await ownedList(p.listId, uid);
    const item = { id: newId(), ...cleanItem(body) };
    await run(`INSERT INTO items (id, list_id, name, link, note, image, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [item.id, p.listId, item.name, item.link, item.note, item.image, Date.now()]);
    notify(`list:${p.listId}`);
    return { id: item.id };
  });
  route('PUT', '/api/lists/:listId/items/:itemId', async ({ uid, p, body }) => {
    await ownedList(p.listId, uid);
    const it = cleanItem(body);
    const changed = await run('UPDATE items SET name = $1, link = $2, note = $3, image = $4 WHERE id = $5 AND list_id = $6',
      [it.name, it.link, it.note, it.image, p.itemId, p.listId]);
    if (!changed) fail(404, 'Souhait introuvable.');
    notify(`list:${p.listId}`);
    return { ok: true };
  });
  route('DELETE', '/api/lists/:listId/items/:itemId', async ({ uid, p }) => {
    await ownedList(p.listId, uid);
    await run('DELETE FROM items WHERE id = $1 AND list_id = $2', [p.itemId, p.listId]);
    notify(`list:${p.listId}`);
    return { ok: true };
  });

  // Claims: never shown to the owner, so the surprise is kept.
  async function notOwner(listId, uid) {
    const list = await listOrFail(listId);
    if (list.owner_uid === uid) fail(403, 'Pas de triche : c’est une surprise !');
    return list;
  }
  route('GET', '/api/lists/:listId/claims', async ({ uid, p }) => {
    await notOwner(p.listId, uid);
    const claims = {};
    for (const c of await rows('SELECT * FROM claims WHERE list_id = $1', [p.listId])) {
      claims[c.item_id] = { claimerUid: c.claimer_uid, claimerName: c.claimer_name };
    }
    return claims;
  });
  route('POST', '/api/lists/:listId/items/:itemId/claim', async ({ uid, p, body }) => {
    await notOwner(p.listId, uid);
    const name = str(body.claimerName, 60, 'claimerName');
    const item = await one('SELECT id FROM items WHERE id = $1 AND list_id = $2', [p.itemId, p.listId]);
    if (!item) fail(404, 'Souhait introuvable.');
    const added = await run(`INSERT INTO claims (item_id, list_id, claimer_uid, claimer_name, created_at)
      VALUES ($1, $2, $3, $4, $5) ON CONFLICT (item_id) DO NOTHING`, [p.itemId, p.listId, uid, name, Date.now()]);
    if (!added) fail(409, 'Trop tard, quelqu’un vient de choisir ce cadeau !');
    notify(`list:${p.listId}`);
    return { ok: true };
  });
  route('DELETE', '/api/lists/:listId/items/:itemId/claim', async ({ uid, p }) => {
    const removed = await run('DELETE FROM claims WHERE item_id = $1 AND list_id = $2 AND claimer_uid = $3',
      [p.itemId, p.listId, uid]);
    if (!removed) fail(403, 'Tu ne peux annuler que tes propres choix.');
    notify(`list:${p.listId}`);
    return { ok: true };
  });

  // ---- HTTP plumbing ----
  function events(req, res, url) {
    const list = url.searchParams.get('list');
    const group = url.searchParams.get('group');
    const channel = list ? `list:${list}` : group ? `group:${group}` : null;
    if (!channel) { res.writeHead(400).end(); return; }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive',
    });
    res.write('retry: 3000\n\n');
    const unsub = subscribe(channel, res);
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.on('close', () => { clearInterval(ping); unsub(); });
  }

  function serveStatic(req, res, pathname) {
    if (!staticDir || !existsSync(staticDir)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        .end('Lance « npm run build » pour générer le site, ou utilise « npm run dev ».');
      return;
    }
    let file = normalize(join(staticDir, decodeURIComponent(pathname)));
    if (!file.startsWith(normalize(staticDir + sep)) && file !== normalize(staticDir)) {
      res.writeHead(403).end();
      return;
    }
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(staticDir, 'index.html');
    const type = MIME[extname(file)] || 'application/octet-stream';
    const noCache = file.endsWith('index.html') || file.endsWith('sw.js');
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': noCache ? 'no-cache' : 'public, max-age=31536000' });
    res.end(readFileSync(file));
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith('/api/')) {
      if (req.method === 'GET' || req.method === 'HEAD') serveStatic(req, res, url.pathname);
      else res.writeHead(405).end();
      return;
    }
    if (url.pathname === '/api/events' && req.method === 'GET') {
      events(req, res, url);
      return;
    }
    try {
      const r = routes.find((x) => x.method === req.method && x.re.test(url.pathname));
      if (!r) fail(404, 'Route inconnue');
      const m = url.pathname.match(r.re);
      const p = Object.fromEntries(r.keys.map((k, i) => [k, m[i + 1]]));
      const uid = uidOf(req);
      const body = ['POST', 'PUT'].includes(req.method) ? await readJson(req) : {};
      const result = await r.handler({ uid, p, body });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(result));
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: status === 500 ? 'Erreur du serveur' : e.message }));
    }
  }

  return createServer((req, res) => { handle(req, res); });
}
