// UI geometry only. Use the visible viewport, including mobile keyboards/zoom.
export function accountDropdownPosition(rect, viewport) {
  const margin = 12, gap = 6;
  const originLeft = viewport.left ?? 0, originTop = viewport.top ?? 0;
  const width = Math.min(Math.max(rect.width, 420), Math.max(0, viewport.width - margin * 2));
  const left = Math.max(originLeft + margin,
    Math.min(rect.left, originLeft + viewport.width - margin - width));
  const below = Math.max(0, originTop + viewport.height - rect.bottom - gap - margin);
  const above = Math.max(0, rect.top - originTop - gap - margin);
  const upwards = below < 240 && above > below;
  const maxHeight = Math.min(300, upwards ? above : below);
  const top = upwards
    ? Math.min(rect.top - gap, originTop + viewport.height - margin)
    : Math.max(originTop + margin,
      Math.min(rect.bottom + gap, originTop + viewport.height - margin - maxHeight));
  // Anchor the actual bottom edge above the input even with only one result.
  return { left, top, width, maxHeight, transform: upwards ? "translateY(-100%)" : undefined };
}
