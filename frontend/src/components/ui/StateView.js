export function StateView({ chargement, erreur, vide, children, reessayer }) {
  if (chargement) return <div className="muted" role="status">Chargement…</div>;
  if (erreur)
    return (
      <div className="muted" role="alert">
        <p>{erreur}</p>
        {reessayer && (
          <button className="text-btn" onClick={reessayer}>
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

export function ReportState({ rapport }) {
  const message = {
    loading: "Mise à jour des données comptables en cours…",
    error: "Données comptables indisponibles.",
    stale: "Les données comptables doivent être actualisées.",
    invalid: rapport.erreurRapport,
    limit: "Limite monétaire dépassée : les rapports ne peuvent pas être calculés.",
  }[rapport.etatRapport];
  return <div className="muted" role={rapport.etatRapport === "loading" ? "status" : "alert"}>
    <p>{message}</p>
  </div>;
}
