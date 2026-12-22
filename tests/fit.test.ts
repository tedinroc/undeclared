import { describe, expect, it } from 'vitest';
import { frame, locate, type Page } from '../static/ui/src/fit';

const TEXT = 'Tavorelle tavorelline tablets Each contains lactose Take ONE ONCE daily Swallow whole with water Store below 25 °C Keep out of the sight and reach children Marrowdale Laboratories Quay Lane'.split(' ');
/** Words spread over a sheet of 2000 by 1111 pixels, given in percent of the sheet they are printed on. */
function sheet({ s = 1, x = 0, y = 0, w = 2000, h = 1111, move = (_: string, i: number) => [0, 0] as number[], more = [] as [string, number, number][] } = {}): Page {
  const at = (q: string, X: number, Y: number) => ({ s: q, x: ((X - 20 * s) / w) * 100, y: ((Y - 8 * s) / h) * 100, w: ((40 * s) / w) * 100, h: ((16 * s) / h) * 100, a: 0 });
  return { w, h, pages: 1, words: [...TEXT.map((q, i) => { const [u, v] = move(q, i); return at(q, (80 + ((i * 397) % 1840) + u) * s + x, (60 + ((i * 211) % 990) + v) * s + y); }), ...more.map(([q, X, Y]) => at(q, X, Y))] };
}

describe('the approved label on a larger sheet', () => {
  // The label at 77% of the sheet width, with a slug line that repeats one of its words.
  const marks = { s: 0.77, x: 230, y: 250, w: 2000, h: 1430, more: [['Job', 200, 60], ['48213', 260, 60], ['tablets', 330, 60], ['Cyan', 900, 1390]] as [string, number, number][] };
  it('is found by its words', () => { const f = frame(sheet(), sheet(marks))!; expect(f.s).toBeCloseTo(1 / 0.77, 4); expect(f.x).toBeCloseTo(-230 / 0.77, 1); expect(f.y).toBeCloseTo(-250 / 0.77, 1); });
  it('is found when a third of the words moved or changed', () => { const f = frame(sheet(), sheet({ ...marks, move: (_, i) => (i % 3 ? [0, 0] : [60 + i * 7, -40 - i * 5]) }))!; expect(f.s).toBeCloseTo(1 / 0.77, 3); expect(Math.abs(f.x + 230 / 0.77)).toBeLessThan(1); });
  it('is not looked for on the same artboard', () => { expect(frame(sheet(), sheet())).toBeNull(); expect(frame(sheet(), sheet({ s: 1.003, x: -3, y: -2 }))).toBeNull(); });
  it('is known to be cut off by the page', () => { expect(frame(sheet(), sheet({ s: 1.2, x: -200, y: -111 }))!.cut).toBe(true); expect(frame(sheet(), sheet(marks))!.cut).toBe(false); });
  it('is not found among other words or in a scan', () => {
    expect(locate(sheet(), sheet({ move: (_, i) => [(i * 733) % 600, (i * 577) % 500] }))).toBeNull();
    expect(frame(sheet(), { ...sheet(marks), words: null })).toBeNull();
  });
});
