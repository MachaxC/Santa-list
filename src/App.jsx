import { useEffect, useState } from 'react';
import { userReady } from './firebase';
import Home from './pages/Home';
import OwnerList from './pages/OwnerList';
import GuestList from './pages/GuestList';
import FamilyPage from './pages/FamilyPage';

function parseRoute() {
  const hash = window.location.hash.replace(/^#\/?/, '');
  const [section, id, mode] = hash.split('/');
  if (section === 'list' && id) return { page: mode === 'edit' ? 'owner' : 'guest', listId: id };
  if (section === 'famille' && id) return { page: 'family', groupId: id };
  return { page: 'home' };
}

export default function App() {
  const [route, setRoute] = useState(parseRoute);
  const [user, setUser] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const onHash = () => setRoute(parseRoute());
    window.addEventListener('hashchange', onHash);
    userReady.then(setUser).catch((e) => setError(e.message));
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return (
    <div className="app">
      <header className="topbar">
        <a href="#/" className="brand">🎅 Ma liste au Père Noël</a>
      </header>
      <main>
        {error && <p className="error">Connexion impossible : {error}</p>}
        {!user && !error && <p className="muted center">Chargement…</p>}
        {user && route.page === 'home' && <Home user={user} />}
        {user && route.page === 'owner' && <OwnerList key={route.listId} user={user} listId={route.listId} />}
        {user && route.page === 'family' && <FamilyPage key={route.groupId} user={user} groupId={route.groupId} />}
        {user && route.page === 'guest' && <GuestList key={route.listId} user={user} listId={route.listId} />}
      </main>
    </div>
  );
}
