import { useEffect, useState } from 'react';
import { addListToGroup, createList, getGroup, getList, watchGroupLists } from '../lib/api';
import { appUrl, shareLink } from '../lib/share';
import { getGuestName, getMyLists, rememberGroup, rememberMyList, rememberVisitedList, setGuestName } from '../lib/storage';

export default function FamilyPage({ user, groupId }) {
  const [group, setGroup] = useState(undefined);
  const [lists, setLists] = useState([]);
  const [name, setName] = useState(getGuestName());
  const [creating, setCreating] = useState(false);
  const [shareMsg, setShareMsg] = useState('');
  const [error, setError] = useState(null);
  const [ownLists, setOwnLists] = useState([]);

  // My lists from other families/links, so I can add the same list here.
  useEffect(() => {
    Promise.all(getMyLists().map((l) => getList(l.id).catch(() => null)))
      .then((all) => setOwnLists(all.filter((l) => l && l.ownerUid === user.uid)));
  }, [user.uid]);

  useEffect(() => {
    getGroup(groupId).then((g) => {
      setGroup(g);
      if (g) rememberGroup(g);
    }).catch((e) => setError(e.message));
  }, [groupId]);

  useEffect(() => {
    if (!group) return undefined;
    return watchGroupLists(groupId, (all) => {
      setLists(all);
      all.forEach((l) => (l.ownerUid === user.uid ? rememberMyList(l) : rememberVisitedList(l)));
    }, (e) => setError(e.message));
  }, [group, groupId, user.uid]);

  if (error) return <p className="error">{error}</p>;
  if (group === undefined) return <p className="muted center">Chargement…</p>;
  if (group === null) return <p className="card center">Cette famille n’existe pas.</p>;

  const myList = lists.find((l) => l.ownerUid === user.uid);
  const others = lists.filter((l) => l.ownerUid !== user.uid);

  async function createMine(e) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    setCreating(true);
    try {
      setGuestName(n);
      const list = await createList({ title: `La liste de Noël de ${n}`, ownerName: n, ownerUid: user.uid, groupId });
      rememberMyList(list);
      window.location.hash = `#/list/${list.id}/edit`;
    } catch (err) {
      setError(err.message);
      setCreating(false);
    }
  }

  async function addExisting(list) {
    setCreating(true);
    try {
      await addListToGroup(list, groupId);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function share() {
    const msg = await shareLink({
      title: group.name,
      text: `Rejoins « ${group.name} » 🎄 Tu y trouveras toutes nos listes au Père Noël, et tu peux créer la tienne !`,
      url: appUrl(`#/famille/${groupId}`),
    });
    setShareMsg(msg);
    if (msg) setTimeout(() => setShareMsg(''), 4000);
  }

  return (
    <div className="stack">
      <section className="card hero">
        <h1>👨‍👩‍👧 {group.name}</h1>
        <p className="muted">Toutes les listes de la famille, au même endroit. Partage ce lien une seule fois : chacun peut y ajouter sa liste.</p>
        <button className="primary" onClick={share}>📤 Inviter dans la famille</button>
        {shareMsg && <p className="success small">{shareMsg}</p>}
      </section>

      <section className="card">
        <h2>Les listes</h2>
        {lists.length === 0 && <p className="muted">Personne n’a encore créé de liste ici.</p>}
        <ul className="links">
          {myList && (
            <li><a href={`#/list/${myList.id}/edit`}>⭐ Ma liste <span className="muted">· {myList.title}</span></a></li>
          )}
          {others.map((l) => (
            <li key={l.id}><a href={`#/list/${l.id}`}>🎁 {l.ownerName} <span className="muted">· {l.title}</span></a></li>
          ))}
        </ul>
      </section>

      {!myList && ownLists.length > 0 && (
        <section className="card stack">
          <h2>Ajouter ma liste à la famille</h2>
          <p className="muted small">C’est la même liste partout : un cadeau réservé ici l’est aussi dans tes autres familles.</p>
          {ownLists.map((l) => (
            <button key={l.id} className="primary" disabled={creating} onClick={() => addExisting(l)}>
              ➕ Ajouter « {l.title} »
            </button>
          ))}
        </section>
      )}

      {!myList && ownLists.length === 0 && (
        <form className="card stack" onSubmit={createMine}>
          <h2>Ajouter ma liste à la famille</h2>
          <label>
            Ton prénom
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required placeholder="Lulu" />
          </label>
          <button className="primary" disabled={creating}>{creating ? 'Création…' : 'Créer ma liste'}</button>
        </form>
      )}
    </div>
  );
}
