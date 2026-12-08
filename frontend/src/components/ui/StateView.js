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

export function ReportState({ rapport }) {
  const message = {
    loading: "Chargement du registre comptable…",
    error: rapport.erreur ?? "Le registre comptable est indisponible.",
    stale: rapport.erreurActualisation ?? "Les données doivent être actualisées avant de calculer les rapports.",
    invalid: rapport.erreurRapport,
    limit: "Limite monétaire dépassée : les rapports ne peuvent pas être calculés.",
  }[rapport.etatRapport];
  return <div className={rapport.etatRapport === "loading" ? "glass card empty" : "error"}
    role="alert">
    <p>{message}</p>
    {rapport.etatRapport === "stale" || rapport.etatRapport === "error" ?
      <button className="btn" onClick={() => void rapport.rafraichir().catch(() => {})}>
        Réessayer
      </button> : null}
  </div>;
}
