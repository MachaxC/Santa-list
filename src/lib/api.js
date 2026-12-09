import { getToken } from './user';

async function request(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'X-User-Token': getToken(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Erreur ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/** Returns null instead of throwing when the thing does not exist (or was deleted). */
const orNull = (p) => p.catch((e) => { if (e.status === 404) return null; throw e; });

/**
 * Loads data now, then reloads it every time the server says it changed.
 * Returns an unsubscribe function.
 */
function watch(channel, load, cb, onError) {
  let stopped = false;
  const refresh = () => load().then((d) => { if (!stopped) cb(d); }, (e) => { if (!stopped) onError?.(e); });
  const es = new EventSource(`/api/events?${channel}`);
  es.onmessage = refresh;
  es.onopen = refresh; // also catches up after a lost connection
  refresh();
  return () => { stopped = true; es.close(); };
}

// ---- Families ----
export const createGroup = ({ name }) => request('POST', '/groups', { name });
export const getGroup = (groupId) => orNull(request('GET', `/groups/${groupId}`));
export const renameGroup = (groupId, name) => request('PUT', `/groups/${groupId}`, { name: name.trim() });
export const deleteGroup =(groupId) => request('DELETE', `/groups/${groupId}`);
export const watchGroupLists = (groupId, cb, onError) =>
  watch(`group=${groupId}`, () => request('GET', `/groups/${groupId}/lists`), cb, onError);

/** One list can be shown in several families; locks are per list, so they are shared everywhere. */
export const addListToGroup = (list, groupId) => request('PUT', `/groups/${groupId}/lists/${list.id}`);
export const removeListFromGroup = (listId, groupId) => request('DELETE', `/groups/${groupId}/lists/${listId}`);

// ---- Lists ----
export const createList = ({ title, ownerName, groupId = null }) => request('POST', '/lists', { title, ownerName, groupId });
export const getList = (listId) => orNull(request('GET', `/lists/${listId}`));
export const deleteList = (listId) => request('DELETE', `/lists/${listId}`);

// ---- Wishes ----
export const watchItems = (listId, cb, onError) =>
  watch(`list=${listId}`, () => request('GET', `/lists/${listId}/items`), cb, onError);

function cleanItem({ name, link, image, note }) {
  return { name: name.trim(), link: link?.trim() || null, image: image || null, note: note?.trim() || null };
}
export const addItem = (listId, item) => request('POST', `/lists/${listId}/items`, cleanItem(item));
export const updateItem = (listId, itemId, item) => request('PUT', `/lists/${listId}/items/${itemId}`, cleanItem(item));
export const deleteItem = (listId, itemId) => request('DELETE', `/lists/${listId}/items/${itemId}`);

// ---- Locks (guests only — the server refuses them to the list owner) ----
export const watchClaims = (listId, cb, onError) =>
  watch(`list=${listId}`, () => request('GET', `/lists/${listId}/claims`), cb, onError);

/** Fails with status 409 if someone else locked it first. */
export const claimItem = (listId, itemId, claimerName) =>
  request('POST', `/lists/${listId}/items/${itemId}/claim`, { claimerName });
export const unclaimItem = (listId, itemId) => request('DELETE', `/lists/${listId}/items/${itemId}/claim`);
