import { useRef, useState } from 'react';
import { compressImage } from '../lib/image';

const empty = { name: '', link: '', note: '', image: null };

function normalizeLink(link) {
  const l = link.trim();
  if (!l) return '';
  return /^https?:\/\//i.test(l) ? l : `https://${l}`;
}

export default function ItemForm({ initial, onSubmit, onCancel, submitLabel = 'Ajouter à ma liste' }) {
  const [item, setItem] = useState({ ...empty, ...initial });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef();

  const set = (k) => (e) => setItem({ ...item, [k]: e.target.value });

  async function onPickPhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setItem({ ...item, image: await compressImage(file) });
    } catch {
      setError('Impossible de lire cette photo.');
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (!item.name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ ...item, link: normalizeLink(item.link) });
      if (!initial) setItem(empty);
      if (fileRef.current) fileRef.current.value = '';
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <label>
        Qu’est-ce que tu souhaites ?
        <input value={item.name} onChange={set('name')} maxLength={200} required placeholder="Une écharpe rouge" />
      </label>
      <label>
        Lien vers une boutique <span className="muted">(facultatif)</span>
        <input value={item.link} onChange={set('link')} inputMode="url" placeholder="https://…" />
      </label>
      <label>
        Détails <span className="muted">(taille, couleur… facultatif)</span>
        <input value={item.note} onChange={set('note')} maxLength={1000} placeholder="Taille M" />
      </label>
      <div className="photo-row">
        {item.image && <img src={item.image} alt="" className="thumb" />}
        <label className="button ghost">
          📷 {item.image ? 'Changer la photo' : 'Ajouter une photo'}
          <input ref={fileRef} type="file" accept="image/*" onChange={onPickPhoto} hidden />
        </label>
        {item.image && (
          <button type="button" className="ghost" onClick={() => setItem({ ...item, image: null })}>Retirer la photo</button>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="primary" disabled={busy}>{busy ? 'Enregistrement…' : submitLabel}</button>
        {onCancel && <button type="button" className="ghost" onClick={onCancel}>Annuler</button>}
      </div>
    </form>
  );
}
