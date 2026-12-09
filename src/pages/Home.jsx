import { useEffect, useState } from 'react';
import { createGroup, deleteGroup, createList, getGroup, getList, removeListFromGroup, deleteList } from '../lib/api';
import {
  getGroups, getMyLists, getVisitedLists, getGuestName, rememberGroup, rememberMyList, setGuestName, forgetGroup, forgetList, updateGroup,
} from '../lib/storage';

export default function Home({ user }) {
  const [ownerName, setOwnerName] = useState(getGuestName());
  const [title, setTitle] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);

  // Forget lists and families that no longer exist on the server
  // (deleted by someone, or wiped with « npm run reset »).
  useEffect(() => {
    const checks = [
      ...getGroups().map((g) => getGroup(g.id).then((x) => (x ? updateGroup(x) : forgetGroup(g.id)))),
      ...[...getMyLists(), ...getVisitedLists()].map((l) => getList(l.id).then((x) => !x && forgetList(l.id))),
    ];
    Promise.allSettled(checks).then(refresh);
  }, []);

  const myLists = getMyLists();
  const groups = getGroups();
  const visited = getVisitedLists();

  async function onCreateFamily(e) {
    e.preventDefault();
    if (!familyName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const group = await createGroup({ name: familyName.trim() });
      rememberGroup(group);
      setFamilyName('');
      refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeFamily(group) {
    const ok = window.confirm(
      `Supprimer la famille « ${group.name} » ?\n\nLe lien ne marchera plus. Les listes de chacun ne sont pas effacées : `
      + 'elles restent accessibles avec leur propre lien.',
    );
    if (!ok) return;
    setError(null);
    try {
      await deleteGroup(group.id);
      forgetGroup(group.id);
    } catch (err) {
      if (err.status === 404) forgetGroup(group.id); // already gone
      else setError(err.message);
    }
    refresh();
  }
  
  async function onCreateList(e) {
    e.preventDefault();
    const n = ownerName.trim();
    if (!n) return;
    setBusy(true);
    setError(null);
    try {
      setGuestName(n);
      const list = await createList({
        title: title.trim() || `La liste de Noël de ${n}`, ownerName: n,
      });
      rememberMyList(list);
      window.location.hash = `#/list/${list.id}/edit`;
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function onDeleteList(list) {
    const ok = window.confirm(
      `Supprimer la list « ${list.name} » ?\n\nLa list seras supprimer de toutes les familles. `
    );
    if (!ok) return;
    try {
      await deleteList(list.id);
      forgetList(list.id);
      window.location.hash = `#/home`;
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <section className='card'>
      {myLists.length > 0 && (
        <section >
          <h2>Mes listes</h2>
          <ul className="links">
            {myLists.map((l) => <li key={l.id} className='link-row'>
              <a href={`#/list/${l.id}/edit`}>⭐ {l.title}</a>
              <button className="ghost small danger" onClick={() => onDeleteList(l)}>🗑️ Supprimer ma liste</button>
            </li>
            )}
          </ul>
        </section>
      )}
          
      <form className="card stack" onSubmit={onCreateList}>
        {myLists.length === 0 && (<h2>Écrire une lettre au Père Noël</h2>)}
        {myLists.length > 0 && (<h2>Écrire une nouvelle lettre au Père Noël</h2>)}
        <label>
          Ton prénom
          <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} maxLength={60} required placeholder="Marie" />
        </label>
        <label>
          Titre de la liste <span className="muted">(facultatif)</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Noël 2026" />
        </label>
        <button className="primary" disabled={busy}>{busy ? 'Création…' : 'Créer ma liste'}</button>
      </form>
      </section>

      <section className="card">
      {groups.length > 0 && (
        <section >
          <h2>Mes familles</h2>
          <ul className="links">
            {groups.map((g) =>
            <li key={g.id} className='link-row' >
              <a href={`#/famille/${g.id}`}>👨‍👩‍👧 {g.name}</a>
              {g.createdBy === user.uid && (
                <button className="gost danger right" onClick={() => removeFamily(g)}>🗑️</button>
              )}
            </li>)}
          </ul>
        </section>
      )}
      <form className="card stack" onSubmit={onCreateFamily}>
        <h2>Créer une famille</h2>
        <p className="muted small">Un seul lien à partager pour réunir les listes de tout le monde.</p>
        <label>
          Nom de la famille
          <input value={familyName} onChange={(e) => setFamilyName(e.target.value)} maxLength={100} required placeholder="Noël en famille 2026" />
        </label>
        <button className="primary" disabled={busy}>Créer la famille</button>
      </form>
      </section>
      {visited.length > 0 && (
        <section className="card">
          <h2>Les listes de mes proches</h2>
          <ul className="links">
            {visited.map((l) => (
              <li key={l.id}><a href={`#/list/${l.id}`}>🎁 {l.ownerName} <span className="muted">· {l.title}</span></a></li>
            ))}
          </ul>
        </section>
      )}

      {error && <p className="error">{error}</p>}
    

      <p className="muted small center">
        On t’a envoyé un lien ? Ouvre-le : la liste ou la famille restera ensuite ici, sur l’accueil.
      </p>
    </div>
  );
}
