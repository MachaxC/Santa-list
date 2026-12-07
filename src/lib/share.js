/** Opens the phone's share sheet, or copies the link. Returns a message to show, or ''. */
export async function shareLink({ title, text, url }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return '';
    } catch (e) {
      if (e.name === 'AbortError') return '';
    }
  }
  await navigator.clipboard.writeText(url);
  return 'Lien copié ! Colle-le dans un message à ta famille.';
}

export const appUrl = (hash) => `${window.location.origin}${window.location.pathname}${hash}`;
