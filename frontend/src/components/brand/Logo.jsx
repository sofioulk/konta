export function Logo({ compact = false, className = "" }) {
  return (
    <div className={"wordmark " + className} aria-label="KONTA">
      <span>{compact ? "K" : "KONTA"}</span>
      <i aria-hidden />
    </div>
  );
}
