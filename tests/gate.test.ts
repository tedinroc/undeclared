import { describe, expect, it } from 'vitest';
import { wayOut } from '../src/reconcile.js';
const f = (id: string, type: string, open = true) => ({ id, type, open });
describe('what a refused label needs', () => {
  it('asks for a new proof when a decision is not enough', () => {
    expect(wayOut([f('a', 'WRONG_TEXT'), f('b', 'WRONG_VALUE')])).toBe('It needs a corrected proof.');
    expect(wayOut([f('a', 'WRONG_TEXT'), f('b', 'UNDECLARED')])).toBe('It needs a corrected proof.');
  });
  it('names the owner when a decision is enough', () => expect(wayOut([f('a', 'UNDECLARED'), f('b', 'DECLARED')])).toBe('It needs a corrected proof or a decision by the owner.'));
  it('leaves out what an owner has accepted, and what is closed', () => expect(wayOut([f('a', 'STYLE'), f('b', 'CONFLICT'), f('c', 'WRONG_TEXT', false)], { a: { reason: 'ok' } } as any)).toBe('The request or the label spec needs a correction.'));
  it('says both when both are wrong', () => expect(wayOut([f('a', 'MISSING'), f('b', 'NO_ZONE')])).toBe('It needs a corrected proof. The request or the label spec needs a correction.'));
});
