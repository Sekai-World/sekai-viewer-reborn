import { describe, expect, it } from "vitest";
import { renderText } from "./text";

const inkOf = async (width: number, height: number, text: string, size: number) => {
  const { data, info } = await (
    await renderText(text, size, width, height)
  )
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const columns = new Set<number>();
  const rows = new Set<number>();
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      if (data[(y * info.width + x) * 4 + 3]! > 128) {
        columns.add(x);
        rows.add(y);
      }
    }
  }
  return { info, columns: [...columns], rows: [...rows] };
};

describe("renderText", () => {
  it("draws the text from the left edge, centred on the box's height", async () => {
    const { info, columns, rows } = await inkOf(200, 48, "Lv.60", 28);
    expect([info.width, info.height]).toEqual([200, 48]);
    expect(Math.min(...columns)).toBeLessThanOrEqual(3);
    expect(Math.max(...columns)).toBeLessThan(120);
    const top = Math.min(...rows);
    const bottom = 47 - Math.max(...rows);
    expect(Math.abs(top - bottom)).toBeLessThanOrEqual(2);
  });

  it("shrinks text larger than its box to fit it", async () => {
    const { info, columns } = await inkOf(40, 20, "Lv.60 Lv.60 Lv.60", 28);
    expect([info.width, info.height]).toEqual([40, 20]);
    expect(columns.length).toBeGreaterThan(0);
  });

  it("draws markup characters as text", async () => {
    const { columns } = await inkOf(200, 48, "<b>&", 28);
    expect(columns.length).toBeGreaterThan(0);
  });
});
