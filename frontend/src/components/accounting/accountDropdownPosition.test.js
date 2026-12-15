import { describe, expect, it } from "vitest";
import { accountDropdownPosition } from "./accountDropdownPosition";

describe("account dropdown viewport placement", () => {
  it.each([320, 390, 768, 1024, 1440])("fits a %s px viewport even beside its right edge", (width) => {
    const rect = { left: width - 160, top: 160, bottom: 200, width: 120 };
    const box = accountDropdownPosition(rect, { width, height: 800 });
    expect(box.left).toBeGreaterThanOrEqual(12);
    expect(box.left + box.width).toBeLessThanOrEqual(width - 12);
    expect(box.top + box.maxHeight).toBeLessThanOrEqual(788);
    expect(box.width).toBeGreaterThan(rect.width);
  });
  it("opens upward near the bottom and caps its height", () => {
    const box = accountDropdownPosition({ left: 200, top: 700, bottom: 740, width: 280 }, { width: 1024, height: 768 });
    expect(box.top).toBe(694);
    expect(box.transform).toBe("translateY(-100%)");
    expect(box.top - box.maxHeight).toBeGreaterThanOrEqual(12);
    expect(box.maxHeight).toBe(300);
  });
  it("respects the visible viewport after mobile zoom or keyboard resize", () => {
    const box = accountDropdownPosition({ left: 85, top: 300, bottom: 340, width: 250 }, {
      left: 60, top: 100, width: 320, height: 300,
    });
    expect(box.left).toBeGreaterThanOrEqual(72);
    expect(box.left + box.width).toBeLessThanOrEqual(368);
    expect(box.top).toBeGreaterThanOrEqual(112);
    expect(box.top).toBeLessThanOrEqual(388);
    expect(box.top - box.maxHeight).toBeGreaterThanOrEqual(112);
  });
});
