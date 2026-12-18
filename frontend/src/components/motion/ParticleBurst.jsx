import { motion } from "framer-motion";
import { useReducedMotion } from "@/hooks/useReducedMotion";
export function ParticleBurst() {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <div className="particle-burst" aria-hidden>
      {Array.from({ length: 32 }, (_, i) => (
        <motion.i
          key={i}
          initial={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          animate={{
            opacity: 0,
            x: Math.cos((i * Math.PI) / 16) * 160,
            y: Math.sin((i * Math.PI) / 16) * 160,
            scale: 0.2,
          }}
          transition={{ duration: 1.2, delay: (i % 4) * 0.03 }}
          style={{
            background: ["var(--green)", "var(--fx-cyan)", "var(--fx-violet)"][
              i % 3
            ],
          }}
        />
      ))}
    </div>
  );
}
