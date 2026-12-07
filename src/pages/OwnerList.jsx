import { useEffect, useState } from 'react';
import ItemCard from '../components/ItemCard';
import ItemForm from '../components/ItemForm';
import { addItem, addListToGroup, deleteItem, getList, updateItem, watchItems } from '../lib/api';
import { appUrl, shareLink } from '../lib/share';
import { getGroups, rememberMyList } from '../lib/storage';

export default function OwnerList({ user, listId }) {
  const [list, setList] = useState(undefined);
  const [items, setItems] = useState([]);
  const [editing, setEditing] = useState(null);
  const [shareMsg, setShareMsg] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    getList(listId).then(setList).catch((e) => setError(e.message));
  }, [listId]);

  const isOwner = list && list.ownerUid === user.uid;

  useEffect(() => {
    if (!isOwner) return undefined;
    rememberMyList(list);
    // NB: the owner only ever watches items — never claims.
    return watchItems(listId, setItems, (e) => setError(e.message));
  }, [isOwner, listId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <p className="error">{error}</p>;
  if (list === undefined) return <p className="muted center">Chargement…</p>;
  if (list === null) return <p className="card center">Cette liste n’existe pas.</p>;
  if (!isOwner) {
    window.location.replace(`#/list/${listId}`);
    return null;
  }

  async function share() {
    const msg = await shareLink({
      title: list.title,
      text: 'Voici ma liste au Père Noël 🎅 Choisis un cadeau et réserve-le pour que personne d’autre ne l’achète !',
      url: appUrl(`#/list/${listId}`),
    });
    setShareMsg(msg);
    if (msg) setTimeout(() => setShareMsg(''), 4000);
  }

  async function joinGroup(groupId) {
    await addListToGroup(list, groupId);
    setList({ ...list, groupIds: [...(list.groupIds || []), groupId] });
  }

  const groups = getGroups();
  const inGroups = list.groupIds || [];
  const joined = inGroups.map((id) => groups.find((g) => g.id === id) || { id, name: 'Famille' });
  const notJoined = groups.filter((g) => !inGroups.includes(g.id));

  async function remove(item) {
    if (window.confirm(`Retirer « ${item.name} » de ta liste ?`)) await deleteItem(listId, item.id);
  }

  return (
    <div className="stack">
      <section className="card hero">
        <h1>{list.title}</h1>
        <p className="muted">
          {items.length} souhait{items.length > 1 ? 's' : ''} · Tu peux ajouter des souhaits à tout moment.
          Ce que les autres choisissent reste secret 🤫
        </p>
        <button className="primary" onClick={share}>📤 Partager ma liste</button>
        {shareMsg && <p className="success small">{shareMsg}</p>}
        {joined.length > 0 && (
          <div className="row small">
            Ma liste est visible dans :
            {joined.map((g) => <a key={g.id} href={`#/famille/${g.id}`}>👨‍👩‍👧 {g.name}</a>)}
          </div>
        )}
        {notJoined.length > 0 && (
          <div className="row small">
            Ajouter aussi ma liste à :
            {notJoined.map((g) => (
              <button key={g.id} className="ghost" onClick={() => joinGroup(g.id)}>➕ {g.name}</button>
            ))}
          </div>
        )}
      </section>

      <ItemForm onSubmit={(item) => addItem(listId, item)} />

      {items.length === 0 && <p className="muted center">Ta liste est vide. Ajoute ton premier souhait ci-dessus !</p>}
      {[...items].reverse().map((item) =>
        editing === item.id ? (
          <ItemForm
            key={item.id}
            initial={{ name: item.name, link: item.link || '', note: item.note || '', image: item.image }}
            submitLabel="Enregistrer"
            onCancel={() => setEditing(null)}
            onSubmit={async (data) => { await updateItem(listId, item.id, data); setEditing(null); }}
          />
        ) : (
          <ItemCard key={item.id} item={item}>
            <button className="ghost" onClick={() => setEditing(item.id)}>✏️ Modifier</button>
            <button className="ghost danger" onClick={() => remove(item)}>🗑️ Retirer</button>
          </ItemCard>
        ),
      )}
    </div>
  );
}
