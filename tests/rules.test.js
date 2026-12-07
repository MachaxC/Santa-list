import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, getDocs, collection, setDoc, updateDoc } from 'firebase/firestore';

let env;
const L = 'lists/l1';

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-santa',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, L), { title: 'Xmas', ownerName: 'Marie', ownerUid: 'owner' });
    await setDoc(doc(db, `${L}/items/i1`), { name: 'Scarf' });
    await setDoc(doc(db, `${L}/items/i2`), { name: 'Book' });
    await setDoc(doc(db, `${L}/claims/i2`), { claimerUid: 'alice', claimerName: 'Alice' });
  });
});

const as = (uid) => env.authenticatedContext(uid).firestore();

describe('surprise protection', () => {
  it('owner cannot read claims', async () => {
    await assertFails(getDocs(collection(as('owner'), `${L}/claims`)));
    await assertFails(getDoc(doc(as('owner'), `${L}/claims/i2`)));
  });
  it('owner cannot claim own items', async () => {
    await assertFails(setDoc(doc(as('owner'), `${L}/claims/i1`), { claimerUid: 'owner', claimerName: 'M' }));
  });
  it('guests can read claims', async () => {
    await assertSucceeds(getDocs(collection(as('bob'), `${L}/claims`)));
  });
});

describe('locking', () => {
  it('guest can lock a free item', async () => {
    await assertSucceeds(setDoc(doc(as('bob'), `${L}/claims/i1`), { claimerUid: 'bob', claimerName: 'Bob' }));
  });
  it('cannot lock an already locked item', async () => {
    await assertFails(setDoc(doc(as('bob'), `${L}/claims/i2`), { claimerUid: 'bob', claimerName: 'Bob' }));
  });
  it('cannot lock in someone else\'s name', async () => {
    await assertFails(setDoc(doc(as('bob'), `${L}/claims/i1`), { claimerUid: 'alice', claimerName: 'A' }));
  });
  it('only the claimer can unlock', async () => {
    await assertFails(deleteDoc(doc(as('bob'), `${L}/claims/i2`)));
    await assertFails(deleteDoc(doc(as('owner'), `${L}/claims/i2`)));
    await assertSucceeds(deleteDoc(doc(as('alice'), `${L}/claims/i2`)));
  });
});

describe('items', () => {
  it('owner can add items even after locks exist', async () => {
    await assertSucceeds(setDoc(doc(as('owner'), `${L}/items/i3`), { name: 'Gloves', link: null, note: null, image: null }));
  });
  it('guests cannot edit items', async () => {
    await assertFails(setDoc(doc(as('bob'), `${L}/items/i3`), { name: 'Car' }));
    await assertFails(updateDoc(doc(as('bob'), `${L}/items/i1`), { name: 'Car' }));
    await assertFails(deleteDoc(doc(as('bob'), `${L}/items/i1`)));
  });
});

describe('families', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'groups/g1'), { name: 'Famille C', createdBy: 'owner' });
      await setDoc(doc(db, 'groups/g2'), { name: 'Famille B', createdBy: 'owner' });
      await setDoc(doc(db, 'lists/lulu'), { title: 'Lulu', ownerName: 'Lulu', ownerUid: 'lulu', groupIds: ['g1'] });
      await setDoc(doc(db, 'groups/g1/members/lulu'), { title: 'Lulu', ownerName: 'Lulu', ownerUid: 'lulu' });
    });
  });
  const member = { title: 'Xmas', ownerName: 'Marie', ownerUid: 'owner' };
  it('anyone can create a family', async () => {
    await assertSucceeds(setDoc(doc(as('julie'), 'groups/g3'), { name: 'Amis', createdBy: 'julie' }));
  });
  it('anyone can see the lists of a family', async () => {
    await assertSucceeds(getDocs(collection(as('julie'), 'groups/g1/members')));
  });
  it('cannot browse every list in the database', async () => {
    await assertFails(getDocs(collection(as('julie'), 'lists')));
  });
  it('only the owner can add their list to a family', async () => {
    await assertFails(setDoc(doc(as('julie'), `groups/g1/members/l1`), { ...member, ownerUid: 'julie' }));
    await assertSucceeds(setDoc(doc(as('owner'), `groups/g1/members/l1`), member));
    await assertSucceeds(updateDoc(doc(as('owner'), L), { groupIds: ['g1'] }));
    await assertFails(updateDoc(doc(as('julie'), L), { groupIds: ['g2'] }));
  });
  it('one list in two families shares the same locks', async () => {
    await assertSucceeds(setDoc(doc(as('owner'), `groups/g2/members/l1`), member));
    await assertSucceeds(setDoc(doc(as('julie'), `${L}/claims/i1`), { claimerUid: 'julie', claimerName: 'Julie' }));
    await assertFails(setDoc(doc(as('bob'), `${L}/claims/i1`), { claimerUid: 'bob', claimerName: 'Bob' }));
  });
  it('only the owner can remove their list from a family', async () => {
    await assertFails(deleteDoc(doc(as('julie'), 'groups/g1/members/lulu')));
    await assertSucceeds(deleteDoc(doc(as('lulu'), 'groups/g1/members/lulu')));
  });
});
