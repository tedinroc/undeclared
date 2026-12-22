import { describe, expect, it } from 'vitest';
import { compare, findEan13, gtinCheck, readEan13, type Img } from '../static/ui/src/engine';

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const inv = (s: string) => s.replace(/./g, (c) => (c === '0' ? '1' : '0')), rev = (s: string) => [...s].reverse().join('');
const bars = (d: string) => '101' + [...d.slice(1, 7)].map((c, i) => (PAR[+d[0]][i] === 'L' ? L[+c] : rev(inv(L[+c])))).join('') + '01010' + [...d.slice(7)].map((c) => inv(L[+c])).join('') + '101';
const full = (d: string) => d + gtinCheck(d);
function sheet(w = 600, h = 400): Img & { rect(x: number, y: number, a: number, b: number, v?: number): void } {
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  return { data, w, h, rect(x, y, a, b, v = 0) { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) data.set([v, v, v, 255], (j * w + i) * 4); } };
}
/** Something that looks like lines of print, so that the two sheets can be registered. */
function label(change?: (s: ReturnType<typeof sheet>) => void, dx = 0, dy = 0, code = full('952123450027')) {
  const s = sheet(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let line = 0; line < 8; line++) for (let x = 30; x < 330; ) { const w = 3 + Math.floor(rnd() * 8); s.rect(x + dx, 40 + line * 36 + dy, w, 16 + Math.floor(rnd() * 5)); x += w + 3 + Math.floor(rnd() * 6); }
  [...bars(code)].forEach((c, i) => c === '1' && s.rect(370 + i * 2 + dx, 220 + dy, 2, 110)); change?.(s); return s;
}

const AREA = { x: 350, y: 210, w: 240, h: 130 };

describe('compare', () => {
  it('finds nothing on the same file', () => expect(compare(label(), label()).regions).toEqual([]));
  it('finds nothing when only the position differs', () => expect(compare(label(), label(undefined, 3, -2)).regions).toEqual([]));
  it('finds a small missing mark', () => { const r = compare(label((s) => s.rect(200, 350, 6, 6)), label()).regions; expect(r).toHaveLength(1); expect(Math.abs(r[0].x + r[0].w / 2 - 203)).toBeLessThan(6); });
  it('finds a small extra mark', () => { const r = compare(label(), label((s) => s.rect(450, 60, 6, 6))).regions; expect(r).toHaveLength(1); expect(Math.abs(r[0].x + r[0].w / 2 - 453)).toBeLessThan(6); });
  it('lets a picture draw type a little heavier than a PDF, and still finds a missing mark', () => {
    const heavy = (s: Img): Img => { const d = new Uint8ClampedArray(s.data); for (let i = 4; i < d.length - 4; i += 4) if (s.data[i] > 200 && (s.data[i - 4] < 50 || s.data[i + 4] < 50)) d[i] = d[i + 1] = d[i + 2] = 175; return { data: d, w: s.w, h: s.h, from: 'picture' }; }, a: Img = { ...label((s) => s.rect(200, 350, 6, 6)), from: 'type' };
    expect(compare(a, heavy(a)).regions).toEqual([]); expect(compare(a, heavy(label())).regions).toHaveLength(1);
  });
});
describe('EAN-13', () => {
  it('decodes the bars, not the digits', () => expect(readEan13(label(), AREA)).toBe(full('952123450027')));
  it('finds a barcode anywhere on the sheet', () => expect(findEan13(label())?.code).toBe(full('952123450027')));
  it('decodes a barcode that runs up, down or upside down', () => {
    const p = label(), turn = (q: Img): Img => { const data = new Uint8ClampedArray(q.data.length); for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) { const i = (y * q.w + x) * 4, j = (x * q.h + q.h - 1 - y) * 4; for (let k = 0; k < 4; k++) data[j + k] = q.data[i + k]; } return { data, w: q.h, h: q.w }; };
    let img = p, z = { ...AREA }; for (let i = 0; i < 3; i++) { z = { x: img.h - z.y - z.h, y: z.x, w: z.h, h: z.w }; img = turn(img); expect(readEan13(img, z)).toBe(full('952123450027')); }
  });
  it('sees nothing where there is no barcode', () => expect(readEan13(label(), { x: 0, y: 0, w: 340, h: 400 })).toBeNull());
  it('refuses a code with a wrong check digit', () => { const d = full('952123450027'), bad = d.slice(0, 12) + ((+d[12] + 1) % 10); expect(readEan13(label(undefined, 0, 0, bad), AREA)).toBeNull(); });
});
