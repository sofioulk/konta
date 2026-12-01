import { ShieldCheck } from "lucide-react";
export function HoloBadge({ children }) {
  return (
    <span className="badge holo-badge">
      <ShieldCheck size={14} />
      {children}
    </span>
  );
}
