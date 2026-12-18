export function PageHeader({ titre, description, actions }) {
  return (
    <header className="page-head">
      <div>
        <h1>{titre}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && (
        <div className="actions" data-noprint>
          {actions}
        </div>
      )}
    </header>
  );
}
