const LISTS_KEY = 'santa.myLists';
const VISITED_KEY = 'santa.visitedLists';
const GROUPS_KEY = 'santa.groups';
const NAME_KEY = 'santa.guestName';

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
}

function remember(key, entry) {
  const all = read(key).filter((e) => e.id !== entry.id);
  all.unshift(entry);
  localStorage.setItem(key, JSON.stringify(all));
}

export const getMyLists = () => read(LISTS_KEY);
export const rememberMyList = (list) => remember(LISTS_KEY, { id: list.id, title: list.title });

/** Lists of other people this browser has opened. */
export const getVisitedLists = () => read(VISITED_KEY);
export const rememberVisitedList = (list) =>
  remember(VISITED_KEY, { id: list.id, title: list.title, ownerName: list.ownerName });

export const getGroups = () => read(GROUPS_KEY);
export const rememberGroup = (group) =>
  remember(GROUPS_KEY, { id: group.id, name: group.name, createdBy: group.createdBy });

export function getGuestName() {
  return localStorage.getItem(NAME_KEY) || '';
}

export function setGuestName(name) {
  localStorage.setItem(NAME_KEY, name);
}

function forget(key, id) {
  localStorage.setItem(key, JSON.stringify(read(key).filter((e) => e.id !== id)));
}

/** Removes a deleted (or vanished) list from the home page. */
export function forgetList(id) {
  forget(LISTS_KEY, id);
  forget(VISITED_KEY, id);
}
export const forgetGroup = (id) => forget(GROUPS_KEY, id);

/** Updates a remembered family without changing its place in the list. */
export function updateGroup(group) {
  const all = read(GROUPS_KEY).map((e) => (e.id === group.id ? { ...e, name: group.name, createdBy: group.createdBy } : e));
  localStorage.setItem(GROUPS_KEY, JSON.stringify(all));
}
