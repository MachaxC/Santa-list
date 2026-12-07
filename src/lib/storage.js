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
export const rememberGroup = (group) => remember(GROUPS_KEY, { id: group.id, name: group.name });

export function getGuestName() {
  return localStorage.getItem(NAME_KEY) || '';
}

export function setGuestName(name) {
  localStorage.setItem(NAME_KEY, name);
}
