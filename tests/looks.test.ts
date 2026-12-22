import { describe, expect, it } from 'vitest';
import { looks } from '../static/ui/src/looks';
import { gtinCheck, type Img } from '../static/ui/src/engine';
import type { Word } from '../static/ui/src/sheet';

const W = 900, H = 400, NAVY = [20, 33, 61], ZONE = { x: 5, y: 10, w: 80, h: 50 };
type Print = { s: string; x: number; y: number; em?: number; stroke?: number; c?: number[] };
/** A sheet with words made of stems, one for each letter, and the boxes a PDF would give for them. */
function sheet(lines: Print[], extra?: (rect: (x: number, y: number, w: number, h: number, c?: number[]) => void) => void, ground = [255, 255, 255]): { img: Img; words: Word[] } {
  const data = new Uint8ClampedArray(W * H * 4), words: Word[] = []; for (let i = 0; i < W * H; i++) data.set([...ground, 255], i * 4);
  const rect = (x: number, y: number, w: number, h: number, c = NAVY) => { for (let j = Math.round(y); j < Math.round(y + h); j++) for (let i = Math.round(x); i < Math.round(x + w); i++) data.set([...c, 255], (j * W + i) * 4); };
  for (const { s, x, y, em = 30, stroke = em * 0.1, c } of lines) { let at = x; for (const w of s.split(' ')) { [...w].forEach((ch, i) => { const X = at + i * em * 0.5 + 2, code = ch.charCodeAt(0); if (!/[\p{L}\p{N}]/u.test(ch)) return rect(X, y + em * 0.7, 3, 3, c); rect(X, y + em * 0.15, stroke, em * 0.6, c); rect(X, y + em * (0.2 + (code % 5) * 0.1), em * 0.32, stroke, c); }); const wide = w.length * em * 0.5; words.push({ s: w, x: (at / W) * 100, y: (y / H) * 100, w: (wide / W) * 100, h: (em / H) * 100, a: 0 }); at += wide + em * 0.3; } }
  extra?.(rect); return { img: { data, w: W, h: H }, words };
}
const OLD: Print[] = [{ s: 'Keep away from children', x: 60, y: 60, stroke: 5 }, { s: 'Contains oats and milk', x: 60, y: 110 }], base = sheet(OLD);
const say = (b: ReturnType<typeof sheet>, a = base, words = true) => looks(a.img, b.img, words ? a.words : null, words ? b.words : null, ZONE, false);
const change = (i: number, more: Partial<Print>) => OLD.map((l, k) => (k === i ? { ...l, ...more } : l));

describe('looks, with words', () => {
  it('is silent on the same print', () => expect(say(sheet(OLD))).toEqual([]));
  it('is silent when lines move and a line is added', () => expect(say(sheet([{ s: 'Read the leaflet', x: 60, y: 50 }, { ...OLD[0], y: 95 }, { ...OLD[1], x: 90, y: 140 }]))).toEqual([]));
  it('is silent when words are replaced', () => expect(say(sheet(change(1, { s: 'Contains rye and milk' })))).toEqual([]));
  it('is silent when a line goes away', () => expect(say(sheet([OLD[0]]))).toEqual([]));
  it('sees smaller type', () => expect(say(sheet(change(1, { em: 15 })))).toEqual(['“Contains oats and milk” is printed 50% smaller than on the approved label.']));
  it('sees one smaller word', () => expect(say(sheet([OLD[0], { s: 'Contains', x: 60, y: 110 }, { s: 'oats', x: 200, y: 115, em: 24 }, { s: 'and milk', x: 270, y: 110 }]))).toEqual(['“oats” is printed 20% smaller than on the approved label.']));
  it('sees paler type', () => expect(say(sheet(change(1, { c: [170, 175, 188] })))).toEqual(['“Contains oats and milk” is printed paler than on the approved label.']));
  it('sees another colour', () => expect(say(sheet(change(1, { c: [200, 40, 40] })))).toEqual(['“Contains oats and milk” is in another colour.']));
  it('sees lost bold', () => expect(say(sheet(change(0, { stroke: 3 })))).toEqual(['“Keep away from children” is no longer in bold.']));
  it('sees new bold', () => expect(say(sheet(change(1, { stroke: 5 })))).toEqual(['“Contains oats and milk” is now in bold.']));
  it('sees a line through the text', () => expect(say(sheet(OLD, (rect) => rect(60, 124, 300, 2)))).toEqual(['A line was added through “Contains oats and milk”.']));
  it('sees a block in the empty part', () => expect(say(sheet(OLD, (rect) => rect(600, 180, 14, 14, [210, 40, 40])))).toEqual(['Something that is not text was added at the bottom right.']));
  it('sees a block on the text', () => expect(say(sheet(OLD, (rect) => rect(150, 112, 18, 18))).join(' ')).toContain('Something that is not text was added'));
  it('sees a missing frame', () => expect(say(sheet(OLD), sheet(OLD, (rect) => rect(600, 60, 60, 60)))).toEqual(['Something that is not text is missing at the top right.']));
  it('sees a new line printed tiny or almost white', () => {
    expect(say(sheet([...OLD, { s: 'May contain nuts', x: 60, y: 160, em: 12 }]))).toEqual(['“May contain nuts” is printed 60% smaller than the approved text here.']);
    expect(say(sheet([...OLD, { s: 'May contain nuts', x: 60, y: 160, c: [228, 230, 235] }]))).toEqual(['“May contain nuts” is printed much paler than the approved text here.']);
    expect(say(sheet([...OLD, { s: 'May contain nuts', x: 60, y: 160, c: [255, 255, 255] }]))).toEqual(['“May contain nuts” cannot be seen in print.']);
  });
  it('matches words that the file cuts in another way', () => {
    const cut = sheet(OLD); const w = cut.words[4], k = 3 / 8; cut.words.splice(4, 1, { ...w, s: 'Con', w: w.w * k }, { ...w, s: 'tains', x: w.x + w.w * k, w: w.w * (1 - k) }); expect(cut.words.map((q) => q.s)).toContain('tains'); expect(say(cut)).toEqual([]);
  });
});
describe('looks, without words', () => {
  it('is silent on another wording', () => expect(say(sheet(change(1, { s: 'Contains rye and butter' })), base, false)).toEqual([]));
  it('sees a block', () => expect(say(sheet(OLD, (rect) => rect(600, 180, 14, 14, [210, 40, 40])), base, false)).toEqual(['Something that is not text was added at the bottom right.']));
  it('sees a tiny line', () => expect(say(sheet(change(1, { em: 11 })), base, false)).toEqual(['A line of text is much smaller than on the approved label.']));
  it('says nothing over artwork, where it would have to guess', () => { const art = (rect: any) => { for (let i = 0; i < 16; i++) rect(45 + i * 45, 40, 45, 200, [i * 16, 255 - i * 16, (i * 90) % 255]); }; expect(say(sheet(change(1, { em: 11 }), art), sheet(OLD, art), false)).toEqual([]); });
});

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'], inv = (s: string) => s.replace(/./g, (c) => (c === '0' ? '1' : '0')), rev = (s: string) => [...s].reverse().join('');
const bits = (d: string) => '101' + [...d.slice(1, 7)].map((c, i) => (PAR[+d[0]][i] === 'L' ? L[+c] : rev(inv(L[+c])))).join('') + '01010' + [...d.slice(7)].map((c) => inv(L[+c])).join('') + '101', full = (d: string) => d + gtinCheck(d);
describe('looks, barcode', () => {
  const code = (d: string, { tall = 110, unit = 3, digits = true, more = (_: any) => {} } = {}) => sheet([], (rect) => { [...bits(full(d))].forEach((c, i) => c === '1' && rect(120 + i * unit, 60, unit, tall, [0, 0, 0])); if (digits) for (let i = 0; i < 12; i++) { rect(125 + i * 23, 175, 4, 20, [0, 0, 0]); rect(125 + i * 23, 175 + (i % 4) * 5, 14, 4, [0, 0, 0]); } more(rect); }), old = code('952123450010');
  const see = (b: ReturnType<typeof sheet>) => looks(old.img, b.img, null, null, ZONE, true);
  it('is silent on another number', () => expect(see(code('952123450027'))).toEqual([]));
  it('sees short bars', () => expect(see(code('952123450027', { tall: 44 }))[0]).toMatch(/^The bars are 6\d% shorter than on the approved label\.$/));
  it('sees narrow bars', () => expect(see(code('952123450027', { unit: 2 }))[0]).toMatch(/^The bars are 3\d% narrower than on the approved label\.$/));
  it('sees missing digits', () => expect(see(code('952123450027', { digits: false }))).toEqual(['The digits under the bars are missing.']));
  it('sees a block beside the bars', () => expect(see(code('952123450027', { more: (rect) => rect(560, 90, 30, 30, [210, 40, 40]) }))).toEqual(['Something that is not text was added at the top right.']));
});
