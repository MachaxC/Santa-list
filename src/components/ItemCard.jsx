function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export default function ItemCard({ item, children, status }) {
  return (
    <article className={`item card ${status || ''}`}>
      {item.image && <img src={item.image} alt={item.name} className="item-img" loading="lazy" />}
      <div className="item-body">
        <h3>{item.name}</h3>
        {item.note && <p className="muted">{item.note}</p>}
        {item.link && (
          <a href={item.link} target="_blank" rel="noopener noreferrer" className="shop-link">
            🔗 Voir sur {hostOf(item.link)}
          </a>
        )}
        {children && <div className="item-actions">{children}</div>}
      </div>
    </article>
  );
}
