import { useState } from 'react';
import { createGroup, createList } from '../lib/api';
import { getGroups, getMyLists, getVisitedLists, getGuestName, rememberGroup, rememberMyList, setGuestName } from '../lib/storage';

export default function Home({ user }) {
  const [ownerName, setOwnerName] = useState(getGuestName());
  const [title, setTitle] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const myLists = getMyLists();
  const groups = getGroups();
  const visited = getVisitedLists();

  async function onCreateFamily(e) {
    e.preventDefault();
    if (!familyName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const group = await createGroup({ name: familyName.trim(), createdBy: user.uid });
      rememberGroup(group);
      window.location.hash = `#/famille/${group.id}`;
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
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
        title: title.trim() || `La liste de Noël de ${n}`, ownerName: n, ownerUid: user.uid,
      });
      rememberMyList(list);
      window.location.hash = `#/list/${list.id}/edit`;
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      {myLists.length > 0 && (
        <section className="card">
          <h2>Mes listes</h2>
          <ul className="links">
            {myLists.map((l) => <li key={l.id}><a href={`#/list/${l.id}/edit`}>⭐ {l.title}</a></li>)}
          </ul>
        </section>
      )}

      {groups.length > 0 && (
        <section className="card">
          <h2>Mes familles</h2>
          <ul className="links">
            {groups.map((g) => <li key={g.id}><a href={`#/famille/${g.id}`}>👨‍👩‍👧 {g.name}</a></li>)}
          </ul>
        </section>
      )}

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

      <form className="card stack" onSubmit={onCreateFamily}>
        <h2>Créer une famille</h2>
        <p className="muted small">Un seul lien à partager pour réunir les listes de tout le monde.</p>
        <label>
          Nom de la famille
          <input value={familyName} onChange={(e) => setFamilyName(e.target.value)} maxLength={100} required placeholder="Noël en famille 2026" />
        </label>
        <button className="primary" disabled={busy}>Créer la famille</button>
      </form>

      {myLists.length === 0 && (
      <form className="card stack" onSubmit={onCreateList}>
        <h2>Écrire une lettre au Père Noël</h2>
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
      )}

      <p className="muted small center">
        On t’a envoyé un lien ? Ouvre-le : la liste ou la famille restera ensuite ici, sur l’accueil.
      </p>
    </div>
  );
}
