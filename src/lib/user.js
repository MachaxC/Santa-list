const TOKEN_KEY = 'santa.token';

/** Secret random token that identifies this browser/phone. Never shown to anyone. */
export function getToken() {
  let token = localStorage.getItem(TOKEN_KEY);
  if (!token) {
    const bytes = crypto.getRandomValues(new Uint8Array(24)); // works on plain http too
    token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(TOKEN_KEY, token);
  }
  return token;
}

/** Resolves with { uid }: the public id the server derives from the token. */
export const userReady = fetch('/api/me', { headers: { 'X-User-Token': getToken() } }).then(async (r) => {
  if (!r.ok) throw new Error(`le serveur répond ${r.status}`);
  return r.json();
});
