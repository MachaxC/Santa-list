import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { openMemoryDb } from './memory-db.js';

let server;
let base;
let db;

beforeAll(async () => {
  db = await openMemoryDb();
  server = createApp({ db });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
afterAll(async () => {
  await new Promise((r) => server.close(r));
  await db.close();
});

/** Each person is a browser with its own secret token. */
const as = (who) => async (method, path, body) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'X-User-Token': `token-of-${who}-0123456789`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
};
const owner = as('owner');
const alice = as('alice');
const bob = as('bob');

let L; // owner's list
let i1;
let i2;

beforeEach(async () => {
  await db.query('TRUNCATE claims, items, group_lists, lists, groups');
  L = (await owner('POST', '/lists', { title: 'Xmas', ownerName: 'Marie' })).data.id;
  i1 = (await owner('POST', `/lists/${L}/items`, { name: 'Scarf' })).data.id;
  i2 = (await owner('POST', `/lists/${L}/items`, { name: 'Book' })).data.id;
  expect((await alice('POST', `/lists/${L}/items/${i2}/claim`, { claimerName: 'Alice' })).status).toBe(200);
});

describe('identity', () => {
  it('requests without a token are refused', async () => {
    expect((await fetch(`${base}/lists/${L}`)).status).toBe(401);
  });
  it('the public uid is not the secret token', async () => {
    const { data } = await owner('GET', '/me');
    expect(data.uid).not.toContain('token-of-owner');
    expect((await owner('GET', `/lists/${L}`)).data.ownerUid).toBe(data.uid);
  });
});

describe('surprise protection', () => {
  it('owner cannot read claims', async () => {
    expect((await owner('GET', `/lists/${L}/claims`)).status).toBe(403);
  });
  it('owner cannot claim own items', async () => {
    expect((await owner('POST', `/lists/${L}/items/${i1}/claim`, { claimerName: 'M' })).status).toBe(403);
  });
  it('guests can read claims', async () => {
    const { status, data } = await bob('GET', `/lists/${L}/claims`);
    expect(status).toBe(200);
    expect(data[i2].claimerName).toBe('Alice');
  });
});

describe('locking', () => {
  it('guest can lock a free item', async () => {
    expect((await bob('POST', `/lists/${L}/items/${i1}/claim`, { claimerName: 'Bob' })).status).toBe(200);
  });
  it('cannot lock an already locked item', async () => {
    expect((await bob('POST', `/lists/${L}/items/${i2}/claim`, { claimerName: 'Bob' })).status).toBe(409);
  });
  it('only the claimer can unlock', async () => {
    expect((await bob('DELETE', `/lists/${L}/items/${i2}/claim`)).status).toBe(403);
    expect((await owner('DELETE', `/lists/${L}/items/${i2}/claim`)).status).toBe(403);
    expect((await alice('DELETE', `/lists/${L}/items/${i2}/claim`)).status).toBe(200);
  });
});

describe('items', () => {
  it('owner can add items even after locks exist', async () => {
    expect((await owner('POST', `/lists/${L}/items`, { name: 'Gloves' })).status).toBe(200);
  });
  it('guests cannot edit items', async () => {
    expect((await bob('POST', `/lists/${L}/items`, { name: 'Car' })).status).toBe(403);
    expect((await bob('PUT', `/lists/${L}/items/${i1}`, { name: 'Car' })).status).toBe(403);
    expect((await bob('DELETE', `/lists/${L}/items/${i1}`)).status).toBe(403);
  });
  it('keeps wishes in the order they were added, with a numeric date', async () => {
    for (const name of ['A', 'B', 'C', 'D']) await owner('POST', `/lists/${L}/items`, { name });
    const { data } = await bob('GET', `/lists/${L}/items`);
    expect(data.map((i) => i.name)).toEqual(['Scarf', 'Book', 'A', 'B', 'C', 'D']);
    expect(typeof data[0].createdAt).toBe('number');
  });
  it('rejects invalid data', async () => {
    expect((await owner('POST', `/lists/${L}/items`, { name: '' })).status).toBe(400);
    expect((await owner('POST', `/lists/${L}/items`, { name: 'x'.repeat(201) })).status).toBe(400);
  });
});

describe('families', () => {
  let g1;
  let g2;
  beforeEach(async () => {
    g1 = (await owner('POST', '/groups', { name: 'Famille C' })).data.id;
    g2 = (await owner('POST', '/groups', { name: 'Famille B' })).data.id;
  });

  it('anyone can create a family and see its lists', async () => {
    const lulu = as('lulu');
    const lists = await lulu('POST', '/lists', { title: 'Lulu', ownerName: 'Lulu', groupId: g1 });
    expect(lists.status).toBe(200);
    const { data } = await bob('GET', `/groups/${g1}/lists`);
    expect(data.map((l) => l.ownerName)).toEqual(['Lulu']);
  });
  it('family lists are sorted by name, ignoring case', async () => {
    for (const who of ['zoe', 'bea', 'Anna']) {
      await as(who)('POST', '/lists', { title: 'L', ownerName: who, groupId: g1 });
    }
    expect((await bob('GET', `/groups/${g1}/lists`)).data.map((l) => l.ownerName)).toEqual(['Anna', 'bea', 'zoe']);
  });
  it('only the owner can add or remove their list in a family', async () => {
    expect((await bob('PUT', `/groups/${g1}/lists/${L}`)).status).toBe(403);
    expect((await owner('PUT', `/groups/${g1}/lists/${L}`)).status).toBe(200);
    expect((await bob('DELETE', `/groups/${g1}/lists/${L}`)).status).toBe(403);
    expect((await owner('DELETE', `/groups/${g1}/lists/${L}`)).status).toBe(200);
  });
  it('only the creator can rename a family', async () => {
    expect((await bob('PUT', `/groups/${g1}`, { name: 'Pirates' })).status).toBe(403);
    expect((await owner('PUT', `/groups/${g1}`, { name: '   ' })).status).toBe(400);
    const r = await owner('PUT', `/groups/${g1}`, { name: '  Famille Renommée ' });
    expect(r.status).toBe(200);
    expect(r.data.name).toBe('Famille Renommée');
    expect((await bob('GET', `/groups/${g1}`)).data.name).toBe('Famille Renommée');
  });
  it('one list in two families shares the same locks', async () => {
    await owner('PUT', `/groups/${g1}/lists/${L}`);
    await owner('PUT', `/groups/${g2}/lists/${L}`);
    expect((await owner('GET', `/lists/${L}`)).data.groupIds.sort()).toEqual([g1, g2].sort());
    expect((await bob('POST', `/lists/${L}/items/${i1}/claim`, { claimerName: 'Bob' })).status).toBe(200);
    expect((await alice('POST', `/lists/${L}/items/${i1}/claim`, { claimerName: 'Alice' })).status).toBe(409);
  });
});

describe('deleting', () => {
  it('only the creator can delete a family, and the lists survive', async () => {
    const g = (await owner('POST', '/groups', { name: 'Famille' })).data.id;
    await owner('PUT', `/groups/${g}/lists/${L}`);
    expect((await bob('DELETE', `/groups/${g}`)).status).toBe(403);
    expect((await owner('DELETE', `/groups/${g}`)).status).toBe(200);
    expect((await bob('GET', `/groups/${g}`)).status).toBe(404);
    const list = await bob('GET', `/lists/${L}`);
    expect(list.status).toBe(200);
    expect(list.data.groupIds).toEqual([]);
  });
  it('only the owner can delete a list, and everything in it goes away', async () => {
    const g = (await owner('POST', '/groups', { name: 'Famille' })).data.id;
    await owner('PUT', `/groups/${g}/lists/${L}`);
    expect((await alice('DELETE', `/lists/${L}`)).status).toBe(403);
    expect((await owner('DELETE', `/lists/${L}`)).status).toBe(200);
    expect((await bob('GET', `/lists/${L}`)).status).toBe(404);
    expect((await bob('GET', `/groups/${g}/lists`)).data).toEqual([]);
    expect((await db.query('SELECT COUNT(*)::int AS n FROM items')).rows[0].n).toBe(0);
    expect((await db.query('SELECT COUNT(*)::int AS n FROM claims')).rows[0].n).toBe(0);
  });
});
