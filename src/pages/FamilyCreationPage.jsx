import { useEffect, useState } from 'react';
import {addListToGroup, createGroup,  getGroup, getList, watchGroupLists,
} from '../lib/api';
import {
  forgetGroup, getMyLists, rememberGroup, rememberMyList, rememberVisitedList, 
} from '../lib/storage';

export default function FamilyCreationPage({user, listId}) {
  // const [group, setGroup] = useState(undefined);
  const [error, setError] = useState(null);
  const [familyName, setFamilyName] = useState('');
  // const [ownerName, setOwnerName] = useState(getGuestName());
  // const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);

  // My lists from other families/links, so I can add the same list here.
  // useEffect(() => {
  //   Promise.all(getMyLists().map((l) => getList(l.id).catch(() => null)))
  //     .then((all) => setOwnLists(all.filter((l) => l && l.ownerUid === user.uid)));
  // }, [user.uid]);

  // useEffect(() => {
  //   getGroup(groupId).then((g) => {
  //     setGroup(g);
  //     if (g) rememberGroup(g);
  //     else forgetGroup(groupId);
  //   }).catch((e) => setError(e.message));
  // }, [groupId]);

  // useEffect(() => {
  //   if (!group) return undefined;
  //   return watchGroupLists(groupId, (all) => {
  //     setLists(all);
  //     all.forEach((l) => (l.ownerUid === user.uid ? rememberMyList(l) : rememberVisitedList(l)));
  //   }, (e) => {
  //     if (e.status === 404) { forgetGroup(groupId); setGroup(null); } else setError(e.message);
  //   });
  // }, [group, groupId, user.uid]);

  // if (error) return <p className="error">{error}</p>;
  // if (group === undefined) return <p className="muted center">Chargement…</p>;
  // if (group === null) return <p className="card center">Cette famille n’existe pas (ou a été supprimée).</p>;

  // const myList = lists.find((l) => l.ownerUid === user.uid);
  // const others = lists.filter((l) => l.ownerUid !== user.uid);

  async function onCreateFamily(e) {
    e.preventDefault();
    if (!familyName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const group = await createGroup({ name: familyName.trim() });
      rememberGroup(group);
      setFamilyName('');
      // list = getList(listId);
      // await addListToGroup(list, group.id);
      await addListToGroup({ id: listId }, group.id)
      window.location.hash = `#/famille/${group.id}`
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <section className="card hero">
      <form className="card stack" onSubmit={onCreateFamily}>
        <h2>Créer une famille</h2>
        <p className="muted small">Un seul lien à partager pour réunir les listes de tout le monde.</p>
        <label>
        Nom de la famille
        <input value={familyName} onChange={(e) => setFamilyName(e.target.value)} maxLength={100} required placeholder="Noël en famille 2026" />
        </label>
        <button className="primary" disabled={busy}>Créer la famille</button>
      </form>
      
      {error && <p className="error">{error}</p>}
    

      </section>
    </div>
  );
}
