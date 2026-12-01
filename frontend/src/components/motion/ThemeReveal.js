import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
/** Révélation circulaire : seul le cercle SVG change d’échelle. */
export function useThemeReveal() {
  const circle = useRef(null);
  const active = useRef(null);
  const reduced = useReducedMotion();
  useEffect(
    () => () => {
      active.current?.transition.skipTransition();
      active.current?.animations.forEach((animation) => animation.cancel());
      delete document.documentElement.dataset.themeTransition;
    },
    [],
  );
  const reveal = (apply, origin) => {
    active.current?.transition.skipTransition();
    active.current?.animations.forEach((animation) => animation.cancel());
    if (reduced || !document.startViewTransition || !circle.current) {
      delete document.documentElement.dataset.themeTransition;
      apply();
      return;
    }
    const rect = origin?.currentTarget.getBoundingClientRect();
    const x = rect ? rect.left + rect.width / 2 : innerWidth - 60;
    const y = rect ? rect.top + rect.height / 2 : 30;
    const radius = Math.hypot(
      Math.max(x, innerWidth - x),
      Math.max(y, innerHeight - y),
    );
    const dot = circle.current;
    dot.style.transform = `translate(${x}px, ${y}px) scale(0)`;
    document.documentElement.dataset.themeTransition = "true";
    const transition = document.startViewTransition(apply);
    const running = { transition, animations: [] };
    active.current = running;
    void transition.ready
      .then(async () => {
        if (active.current !== running) return;
        const options = {
          duration: 600,
          easing: "cubic-bezier(.16,1,.3,1)",
          fill: "forwards",
        };
        running.animations = [
          dot.animate(
            [
              { transform: `translate(${x}px, ${y}px) scale(0)` },
              { transform: `translate(${x}px, ${y}px) scale(${radius})` },
            ],
            options,
          ),
          document.documentElement.animate(
            { opacity: [1, 1] },
            {
              duration: 600,
              pseudoElement: "::view-transition-new(root)",
            },
          ),
        ];
        await Promise.all(
          running.animations.map((animation) => animation.finished),
        );
      })
      .catch(() => {})
      .finally(() => {
        if (active.current !== running) return;
        delete document.documentElement.dataset.themeTransition;
        running.animations.forEach((animation) => animation.cancel());
        active.current = null;
      });
  };
  const mask = (
    <svg className="theme-reveal-mask" aria-hidden data-noprint>
      <defs>
        <clipPath id="konta-theme-reveal" clipPathUnits="userSpaceOnUse">
          <circle ref={circle} r="1" />
        </clipPath>
      </defs>
    </svg>
  );
  return { reveal, mask };
}
