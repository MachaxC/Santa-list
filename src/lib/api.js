import {
  addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query,
  serverTimestamp, setDoc, updateDoc, arrayUnion, arrayRemove, writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';

export async function createList({ title, ownerName, ownerUid, groupId = null }) {
  const ref = await addDoc(collection(db, 'lists'), {
    title, ownerName, ownerUid, groupIds: [], createdAt: serverTimestamp(),
  });
  const list = { id: ref.id, title, ownerName, ownerUid };
  if (groupId) await addListToGroup(list, groupId);
  return list;
}

/** One list can be shown in several families; locks are per list, so they are shared everywhere. */
// Each family keeps a members/{listId} entry; the list keeps groupIds to link back.
export function addListToGroup(list, groupId) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'lists', list.id), { groupIds: arrayUnion(groupId) });
  batch.set(doc(db, 'groups', groupId, 'members', list.id), {
    title: list.title, ownerName: list.ownerName, ownerUid: list.ownerUid, addedAt: serverTimestamp(),
  });
  return batch.commit();
}

export function removeListFromGroup(listId, groupId) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'lists', listId), { groupIds: arrayRemove(groupId) });
  batch.delete(doc(db, 'groups', groupId, 'members', listId));
  return batch.commit();
}

export async function createGroup({ name, createdBy }) {
  const ref = await addDoc(collection(db, 'groups'), { name, createdBy, createdAt: serverTimestamp() });
  return { id: ref.id, name };
}

export async function getGroup(groupId) {
  const snap = await getDoc(doc(db, 'groups', groupId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export function watchGroupLists(groupId, cb, onError) {
  return onSnapshot(collection(db, 'groups', groupId, 'members'), (snap) => {
    const lists = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    lists.sort((a, b) => a.ownerName.localeCompare(b.ownerName, 'fr'));
    cb(lists);
  }, onError);
}

export async function getList(listId) {
  const snap = await getDoc(doc(db, 'lists', listId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export function watchItems(listId, cb, onError) {
  const q = query(collection(db, 'lists', listId, 'items'), orderBy('createdAt', 'asc'));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), onError);
}

/** Guests only — the security rules refuse this to the list owner. */
export function watchClaims(listId, cb, onError) {
  return onSnapshot(collection(db, 'lists', listId, 'claims'), (snap) => {
    const claims = {};
    snap.docs.forEach((d) => { claims[d.id] = d.data(); });
    cb(claims);
  }, onError);
}

function cleanItem({ name, link, image, note }) {
  const data = { name: name.trim() };
  data.link = link?.trim() || null;
  data.image = image || null;
  data.note = note?.trim() || null;
  return data;
}

export function addItem(listId, item) {
  return addDoc(collection(db, 'lists', listId, 'items'), {
    ...cleanItem(item), createdAt: serverTimestamp(),
  });
}

export function updateItem(listId, itemId, item) {
  return updateDoc(doc(db, 'lists', listId, 'items', itemId), cleanItem(item));
}

export function deleteItem(listId, itemId) {
  return deleteDoc(doc(db, 'lists', listId, 'items', itemId));
}

/** Fails with permission-denied if someone else locked it first. */
export function claimItem(listId, itemId, claimerUid, claimerName) {
  return setDoc(doc(db, 'lists', listId, 'claims', itemId), {
    claimerUid, claimerName, createdAt: serverTimestamp(),
  });
}

export function unclaimItem(listId, itemId) {
  return deleteDoc(doc(db, 'lists', listId, 'claims', itemId));
}
