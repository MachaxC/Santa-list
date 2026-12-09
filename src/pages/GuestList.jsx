import { useEffect, useState } from 'react';
import ItemCard from '../components/ItemCard';
import { claimItem, getList, unclaimItem, watchClaims, watchItems } from '../lib/api';
import { forgetList, getGroups, getGuestName, rememberVisitedList, setGuestName } from '../lib/storage';

export default function GuestList({ user, listId }) {
  const [list, setList] = useState(undefined);
  const [items, setItems] = useState([]);
  const [claims, setClaims] = useState({});
  const [name, setName] = useState(getGuestName());
  const [nameDraft, setNameDraft] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getList(listId).then((l) => {
      setList(l);
      if (!l) forgetList(listId);
      else if (l.ownerUid !== user.uid) rememberVisitedList(l);
    }).catch((e) => setError(e.message));
  }, [listId]);

  const isOwner = list && list.ownerUid === user.uid;
  const isGuest = list && !isOwner;

  useEffect(() => {
    if (!isGuest) return undefined;
    const onErr = (e) => {
      if (e.status === 404) { forgetList(listId); setList(null); } else setError(e.message);
    };
    const u1 = watchItems(listId, setItems, onErr);
    const u2 = watchClaims(listId, setClaims, onErr);
    return () => { u1(); u2(); };
  }, [isGuest, listId]);

  if (error) return <p className="error">{error}</p>;
  if (list === undefined) return <p className="muted center">Chargement…</p>;
  if (list === null) return <p className="card center">Cette liste n’existe pas (ou a été supprimée).</p>;
  if (isOwner) {
    window.location.replace(`#/list/${listId}/edit`);
    return null;
  }

  if (!name) {
    return (
      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!nameDraft.trim()) return;
          setGuestName(nameDraft.trim());
          setName(nameDraft.trim());
        }}
      >
        <h2>🎄 La liste de {list.ownerName}</h2>
        <p>Quel est ton prénom ? Les autres le verront sur les cadeaux que tu choisis (mais pas {list.ownerName}).</p>
        <input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} maxLength={60} required autoFocus />
        <button className="primary">Voir la liste</button>
      </form>
    );
  }

  async function toggle(item) {
    setBusyId(item.id);
    setError(null);
    try {
      const claim = claims[item.id];
      if (claim?.claimerUid === user.uid) {
        await unclaimItem(listId, item.id);
      } else if (!claim) {
        await claimItem(listId, item.id, name);
      }
    } catch (e) {
      if (e.status === 409) {
        window.alert('Trop tard, quelqu’un vient de choisir ce cadeau !');
      } else {
        setError(e.message);
      }
    } finally {
      setBusyId(null);
    }
  }

  const available = items.filter((i) => !claims[i.id]).length;
  const mine = items.filter((i) => claims[i.id]?.claimerUid === user.uid).length;

  return (
    <div className="stack">
      <section className="card hero">
        <h1>{list.title}</h1>
        <p className="muted">
          Bonjour {name} ! {available} cadeau{available > 1 ? 'x' : ''} encore disponible{available > 1 ? 's' : ''}
          {mine > 0 && ` · tu en as choisi ${mine}`}. {list.ownerName} ne peut pas voir qui a choisi quoi 🤫
        </p>
        <div className="row small">
          {getGroups().filter((g) => (list.groupIds || []).includes(g.id)).map((g) => (
            <a key={g.id} href={`#/famille/${g.id}`}>👨‍👩‍👧 {g.name}</a>
          ))}
          <button className="link small" onClick={() => { setGuestName(''); setName(''); }}>Tu n’es pas {name} ?</button>
        </div>
      </section>

      {items.length === 0 && <p className="muted center">{list.ownerName} n’a pas encore ajouté de souhaits.</p>}
      {items.map((item) => {
        const claim = claims[item.id];
        const byMe = claim?.claimerUid === user.uid;
        const status = byMe ? 'mine' : claim ? 'taken' : '';
        return (
          <ItemCard key={item.id} item={item} status={status}>
            {!claim && (
              <button className="primary" disabled={busyId === item.id} onClick={() => toggle(item)}>
                🎁 Je l’offre
              </button>
            )}
            {byMe && (
              <>
                <span className="badge mine">✅ Tu offres ce cadeau</span>
                <button className="ghost" disabled={busyId === item.id} onClick={() => toggle(item)}>Annuler</button>
              </>
            )}
            {claim && !byMe && <span className="badge taken">🔒 Réservé par {claim.claimerName}</span>}
          </ItemCard>
        );
      })}
    </div>
  );
}
