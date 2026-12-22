import { describe, it, expect } from 'vitest';
import { tablesFromAdf, tablesFromStorage, zonesFromTables, declaredFromAdf, readZones, specPageIds } from '../src/spec.js';
import { conflict, sameWords, wordDiff, sayDiff } from '../src/words.js';
import { accounts, refresh } from '../src/privacy.js';
import { gtinOf, matchZones, reconcile, verdict, canAccept } from '../src/reconcile.js';
const row = (c: string[]) => `<tr>${c.map((x) => `<td><p>${x}</p></td>`).join('')}</tr>`;
const table = (rows: string[][]) => `<p>Intro</p><table><tbody><tr>${['Zone', 'X %', 'Y %', 'Width %', 'Height %', 'Owner', 'Class', 'Approved text or value'].map((x) => `<th><p>${x}</p></th>`).join('')}</tr>${rows.map(row).join('')}</tbody></table>`;

describe('label spec on a Confluence page', () => {
  it('reads named entities, breaks and an owner mention', () => {
    const [z] = zonesFromTables(tablesFromStorage(table([['Storage', '1', '2,5', '30', '4', '<ac:link><ri:user ri:account-id="712020:abc"/></ac:link> Quality', 'Critical', 'Do not store above 25&nbsp;&deg;C.<br/>Caf&eacute; &#8211; 5&nbsp;&micro;g']])));
    expect(z).toMatchObject({ name: 'Storage', x: 1, y: 2.5, w: 30, h: 4, owner: 'Quality', ownerAccountId: '712020:abc', critical: true }); expect(z.value).toBe('Do not store above 25 °C. Café – 5 µg');
  });
  it('keeps the linked owner when the spec is a table in the work item', () => {
    const cell = (...c: object[]) => ({ type: 'tableCell', content: [{ type: 'paragraph', content: c }] }), t = (text: string) => ({ type: 'text', text }), row = (...c: object[][]) => ({ type: 'tableRow', content: c.map((x) => cell(...x)) });
    const doc = (owner: object[]) => ({ type: 'doc', content: [{ type: 'table', content: [row([t('Zone')], [t('X %')], [t('Y %')], [t('Width %')], [t('Height %')], [t('Owner')], [t('Text')]), row([t('Strength')], [t('1')], [t('2')], [t('3')], [t('4')], owner, [t('0.5 mg')])] }] });
    const own = (owner: object[]) => { const [z] = zonesFromTables(tablesFromAdf(doc(owner))); return [z.owner, z.ownerAccountId]; };
    expect(own([{ type: 'mention', attrs: { id: '712020:abc', text: '@Kim' } }, t(' Quality')])).toEqual(['Quality', '712020:abc']);
    expect(own([{ type: 'mention', attrs: { id: '712020:abc', text: '@Kim' } }])).toEqual(['Kim', '712020:abc']); expect(own([t('Quality')])).toEqual(['Quality', null]);
  });
  it('skips other tables, and refuses a table with a row it cannot read', () => {
    const other = '<table><tr><th>Name</th></tr><tr><td>x</td></tr></table>', read = (rows: string[][]) => readZones(tablesFromStorage(other + table(rows)));
    expect(read([['A', '1', '1', '5', '5', '', '', '']]).zones).toHaveLength(1);
    expect(read([['A', '1', '1', '5', '5', '', '', ''], ['B', '', '1', '5', '5', '', '', '']])).toMatchObject({ zones: [], trouble: 'The row “B” in the zone table has no position or size.' });
    expect(read([['A', '1', '1', '5', '5', '', '', ''], ['a', '9', '1', '5', '5', '', '', '']]).trouble).toContain('Two rows');
  });
  it('reads merged cells, a title row, and never takes “Approved by” for the approved text', () => {
    const h = (c: string[]) => `<tr>${c.map((x) => `<th>${x}</th>`).join('')}</tr>`, t = `<table><tr><th colspan="8">Carton</th></tr>${h(['Zone', 'Approved by', 'X', 'Y', 'Width', 'Height', 'Owner', 'Label copy'])}<tr><td>A</td><td>Kim</td><td>1</td><td>1</td><td>5</td><td>5</td><td rowspan="2">Quality</td><td>One</td></tr><tr><td>B</td><td>Kim</td><td>9</td><td>1</td><td>5</td><td>5</td><td>Two</td></tr></table>`;
    expect(zonesFromTables(tablesFromStorage(t)).map((z: any) => [z.name, z.owner, z.value])).toEqual([['A', 'Quality', 'One'], ['B', 'Quality', 'Two']]);
  });
  it('prefers the page under “Label spec” over a brief that is linked first', () => {
    const p = (href: string) => ({ type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href } }] }] }), u = (n: number) => `https://x.atlassian.net/wiki/spaces/A/pages/${n}/T`;
    expect(specPageIds({ type: 'doc', content: [p(u(1)), { type: 'heading', content: [{ type: 'text', text: 'Label spec' }] }, p(u(2))] })).toEqual(['2', '1']);
  });
  it('reads declared changes and the page link from the description', () => {
    const t = (text: string, href?: string) => ({ type: 'text', text, ...(href ? { marks: [{ type: 'link', attrs: { href } }] } : {}) }), li = (s: string) => ({ type: 'listItem', content: [{ type: 'paragraph', content: [t(s)] }] });
    const d = { type: 'doc', content: [{ type: 'heading', content: [t('Declared changes')] }, { type: 'bulletList', content: [li('Barcode: new GTIN 9521234500278')] }, { type: 'heading', content: [t('Notes')] }, { type: 'bulletList', content: [li('Colour: not a change')] }, { type: 'paragraph', content: [t('spec', 'https://x.atlassian.net/wiki/spaces/A/pages/123/T')] }] };
    expect(declaredFromAdf(d)).toEqual([{ zone: 'Barcode', text: 'new GTIN 9521234500278' }]); expect(specPageIds(d)).toEqual(['123']);
  });
});

describe('words', () => {
  it('ignores spacing, ligatures and quotes, but not case, digits or decimals', () => {
    expect(sameWords('Aﬃx “A”', 'Affix "A"')).toBe(true); expect(sameWords('0.5 mg', '0.5mg')).toBe(true); expect(sameWords('0.5 mg', '05 mg')).toBe(false); expect(sameWords('ONCE', 'once')).toBe(false); expect(sameWords('5 μg', '5 µg')).toBe(true);
  });
  it('names the words that differ', () => {
    expect(wordDiff('Do not cut the patch', 'Do cut the patch')).toEqual([{ want: 'not', got: '' }]); expect(sayDiff('Dosage', wordDiff('Do not cut the patch', 'Do cut the patch'))).toBe('Dosage: “not” is missing.');
    expect(sayDiff('Strength', wordDiff('0.5 mg', '5 mg'), '0.5 mg', '5 mg')).toBe('Strength says “5 mg”. The spec says “0.5 mg”.');
  });
  it('sees when a request contradicts the spec', () => {
    expect(conflict('5 mg', '0.5 mg')).toBe('5 mg'); expect(conflict('from 0.5 mg to 5 mg', '5 mg')).toBe(''); expect(conflict('add “Read the leaflet.”', 'Keep dry. Read the leaflet.')).toBe(''); expect(conflict('new GTIN 9521234500278', '9521234500346')).toBe('9521234500278'); expect(conflict('new company name', 'Anything')).toBe('');
    expect(conflict('use “7 Harbour Row” instead of “14 Quay Lane”', 'Ltd, 7 Harbour Row')).toBe(''); expect(conflict('0.5 mg instead of 5 mg', '0.5 mg')).toBe(''); expect(conflict('5 mg instead of 0.5 mg', '0.5 mg')).toBe('5 mg');
  });
});

describe('rules', () => {
  const z = (name: string, x: number, value = '', more = {}) => ({ name, x, y: 0, w: 10, h: 10, owner: 'RA', ownerAccountId: null, critical: true, value, ...more }), hit = (x: number) => ({ id: 'D1', x: x + 1, y: 1, w: 2, h: 2, kind: 'altered' }), T = (approved: string, proof: string, hidden = '') => ({ approved, proof, hidden });
  const types = (o: any) => reconcile({ regions: [], declared: [], ...o }).map((f: any) => f.type);
  it('one request covers every panel with that name', () => { const zs = [z('Strength, front', 0, '1 mg'), z('Strength, side', 20, '1 mg')]; expect(matchZones('Strength', zs)).toHaveLength(2); expect(types({ zones: zs, declared: [{ zone: 'Strength', text: 'now 1 mg' }], regions: [hit(0)], texts: { 'Strength, front': T('2 mg', '1 mg'), 'Strength, side': T('2 mg', '2 mg') } })).toEqual(['MISSING', 'VERIFIED']); });
  it('a requested change with a typo stays an error that nobody can accept', () => { const f = reconcile({ zones: [z('Address', 0, 'Port Avelin')], declared: [{ zone: 'Address', text: 'new address' }], regions: [hit(0)], texts: { Address: T('Old', 'Port Avalin') } }); expect(f[0].type).toBe('WRONG_TEXT'); expect(canAccept(f[0])).toBe(false); });
  it('a dropped sentence inside a requested change is found', () => expect(types({ zones: [z('Warnings', 0, 'Keep away from children. Read the leaflet.')], declared: [{ zone: 'Warnings', text: 'add “Read the leaflet.”' }], regions: [hit(0)], texts: { Warnings: T('Keep away from children.', 'Read the leaflet.') } })).toEqual(['WRONG_TEXT']));
  it('pixels win: same words in the file, other print', () => expect(types({ zones: [z('Dosage', 0, 'Do not chew')], regions: [hit(0)], texts: { Dosage: T('Do not chew', 'Do not chew') } })).toEqual(['UNDECLARED']));
  it('covered words are an error even when a change was requested', () => expect(types({ zones: [z('Dosage', 0, 'Do not chew')], declared: [{ zone: 'Dosage', text: 'new text' }], regions: [hit(0)], texts: { Dosage: T('Chew', 'Do not chew', 'not') } })).toEqual(['HIDDEN']));
  it('matching words in a requested zone still need a person', () => { const o = { zones: [z('Address', 0, 'New')], declared: [{ zone: 'Address', text: 'new address' }], regions: [hit(0)], texts: { Address: T('Old', 'New') } }, f = reconcile(o); expect(f[0].type).toBe('VERIFIED'); expect(verdict(f).state).toBe('REVIEW'); expect(verdict(f, { [f[0].id]: {} }).state).toBe('CLEAR'); expect(types({ ...o, looks: { Address: ['“New” is printed 60% smaller than on the approved label.'] } })).toEqual(['STYLE']); });
  it('a new line just outside its zone asks for a larger zone', () => expect(types({ zones: [z('Warnings', 0, 'A B')], declared: [{ zone: 'Warnings', text: 'add “B”' }], texts: { Warnings: { ...T('A', 'A'), beyond: 'B' } } })).toEqual(['NO_ZONE']));
  it('a US barcode has 12 digits', () => { expect(gtinOf('0 12345 67890 5')).toBe('0012345678905'); expect(types({ zones: [z('Barcode', 0, '012345678905')], codes: { Barcode: '0012345678905' }, texts: { Barcode: T('', '0 12345 67890 5') } })).toEqual([]); expect(types({ zones: [z('Barcode', 0, '012345678905')], codes: {} })).toEqual(['UNREADABLE']); });
  it('without text a person must read the change', () => { const f = reconcile({ zones: [z('Dosage', 0, 'Do not chew')], declared: [{ zone: 'Dosage', text: 'new text' }], regions: [hit(0)] }); expect(f[0].type).toBe('DECLARED'); expect(verdict(f).state).toBe('REVIEW'); });
  it('a request edited after the comparison needs the owner', () => { const f = reconcile({ zones: [z('Strength', 0, '5 mg')], declared: [{ zone: 'Strength', text: 'now 5 mg' }], first: [], regions: [hit(0)], texts: { Strength: T('0.5 mg', '5 mg') } }); expect(f.map((x: any) => x.type)).toEqual(['LATE', 'VERIFIED']); expect(verdict(f).state).toBe('BLOCKED'); });
  it('a request that contradicts the spec blocks the print', () => expect(types({ zones: [z('Strength', 0, '0.5 mg')], declared: [{ zone: 'Strength', text: '5 mg' }], regions: [hit(0)], texts: { Strength: T('0.5 mg', '5 mg') } })).toEqual(['WRONG_TEXT', 'CONFLICT']));
  it('digits under the bars must match the bars', () => expect(types({ zones: [z('Barcode', 0, '9521234500278')], codes: { Barcode: '9521234500278' }, texts: { Barcode: T('', '9 521234 500287') } })).toEqual(['WRONG_VALUE']));
  it('a barcode is a code, a sentence with a long number is not', () => { expect(gtinOf('GTIN 9 521234 500278')).toBe('9521234500278'); expect(gtinOf('Call 1234567890123 for help with this medicine')).toBe(''); });
});

describe('names in stored labels', () => {
  const rec = () => ({ issueKey: 'P-1', analysedAt: '2026-01-03', findings: [{ owner: 'Ann', ownerAccountId: 'a' }, { owner: 'Quality', ownerAccountId: null }], decisions: { x: { by: 'Ben', accountId: 'b', at: '2026-01-02' } }, release: { by: 'Ann', accountId: 'a', at: '2026-01-05' }, history: [{ by: 'Undeclared', at: '2026-01-01', what: 'x' }, { by: 'Ben', accountId: 'b', at: '2026-01-01', what: 'y' }] });
  it('reports every person once, with the oldest moment', () => expect(accounts([rec(), rec()])).toEqual([{ accountId: 'a', updatedAt: '2026-01-03' }, { accountId: 'b', updatedAt: '2026-01-01' }]));
  it('changes and erases names, and does not ask again for the same change', () => {
    const r: any = rec(), other = { ...rec(), findings: [], decisions: {}, release: null, history: [] }; expect(refresh([r, other], new Map<string, any>([['a', { closed: true }], ['b', { name: 'Ben B' }]]), '2026-02-01')).toEqual([r]);
    expect(r.release).toEqual({ by: 'Former user', at: '2026-01-05' }); expect(r.findings[0]).toEqual({ owner: 'Former user' }); expect(r.findings[1].owner).toBe('Quality'); expect(r.decisions.x.by).toBe('Ben B'); expect(r.history[1].by).toBe('Ben B'); expect(r.history[0].by).toBe('Undeclared');
    expect(accounts([r])).toEqual([{ accountId: 'b', updatedAt: '2026-02-01' }]);
  });
});
