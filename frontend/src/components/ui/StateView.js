export function StateView({ chargement, erreur, vide, children, reessayer }) {
  if (chargement)
    return <div className="glass card empty">Chargement des données…</div>;
  if (erreur)
    return (
      <div className="error" role="alert">
        <p>{erreur}</p>
        {reessayer && (
          <button className="btn" onClick={reessayer}>
            Réessayer
          </button>
        )}
      </div>
    );
  if (vide)
    return (
      <div className="glass card empty">Aucune donnée pour cette période.</div>
    );
  return <>{children}</>;
}
