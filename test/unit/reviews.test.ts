import { describe, expect, it } from 'vitest';
import { findingsToInlineComments } from '../../src/github/reviews.js';

describe('findingsToInlineComments', () => {
  it('maps findings with valid file/line to inline comments', () => {
    const inline = findingsToInlineComments([
      { severity: 'high', file: 'src/a.ts', line: 10, comment: 'fix this' },
      { severity: 'medium', file: 'src/b.ts', line: 22, comment: 'consider that' },
    ]);

    expect(inline).toEqual([
      { path: 'src/a.ts', line: 10, body: 'fix this' },
      { path: 'src/b.ts', line: 22, body: 'consider that' },
    ]);
  });

  it('drops findings without a file path', () => {
    const inline = findingsToInlineComments([
      { severity: 'high', file: '', line: 10, comment: 'no file' },
    ]);
    expect(inline).toEqual([]);
  });

  it('drops findings with non-positive line numbers', () => {
    const inline = findingsToInlineComments([
      { severity: 'high', file: 'a.ts', line: 0, comment: 'bad line' },
      { severity: 'high', file: 'a.ts', line: -1, comment: 'bad line' },
    ]);
    expect(inline).toEqual([]);
  });

  it('preserves order across input', () => {
    const inline = findingsToInlineComments([
      { severity: 'critical', file: 'a.ts', line: 1, comment: 'first' },
      { severity: 'low', file: 'a.ts', line: 2, comment: 'second' },
    ]);
    expect(inline.map((i) => i.body)).toEqual(['first', 'second']);
  });
});
