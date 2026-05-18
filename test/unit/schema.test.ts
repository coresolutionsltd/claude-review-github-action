import { describe, expect, it } from 'vitest';
import { parseReviewOutput } from '../../src/review/schema.js';

const minimalValid = JSON.stringify({
  summary: 'A small fix to a logging helper. Looks correct.',
  critical: [],
  suggestions: [],
  nits: [],
  verdict: 'APPROVE',
  verdict_reason: 'Clean change',
});

describe('parseReviewOutput', () => {
  it('parses a minimal valid output', () => {
    const review = parseReviewOutput(minimalValid);
    expect(review.summary).toMatch(/logging helper/);
    expect(review.critical).toEqual([]);
    expect(review.suggestions).toEqual([]);
    expect(review.nits).toEqual([]);
    expect(review.verdict).toBe('APPROVE');
    expect(review.verdict_reason).toBe('Clean change');
  });

  it('parses findings with severities and locations', () => {
    const review = parseReviewOutput(
      JSON.stringify({
        summary: 'Mixed findings.',
        critical: [
          { severity: 'critical', file: 'src/a.ts', line: 10, comment: 'null deref' },
        ],
        suggestions: [
          { severity: 'medium', file: 'src/b.ts', line: 22, comment: 'add test' },
        ],
        nits: [{ severity: 'low', file: 'src/c.ts', line: 3, comment: 'rename' }],
        verdict: 'REQUEST_CHANGES',
        verdict_reason: 'Null deref blocks merge',
      }),
    );

    expect(review.critical).toHaveLength(1);
    expect(review.critical[0]).toMatchObject({
      severity: 'critical',
      file: 'src/a.ts',
      line: 10,
    });
    expect(review.verdict).toBe('REQUEST_CHANGES');
  });

  it('drops findings missing required fields', () => {
    const review = parseReviewOutput(
      JSON.stringify({
        summary: 'Some findings malformed.',
        critical: [
          { severity: 'high', file: '', line: 10, comment: 'missing file' },
          { severity: 'high', file: 'a.ts', line: 0, comment: 'bad line' },
          { severity: 'high', file: 'a.ts', line: 5, comment: '' },
          { severity: 'high', file: 'a.ts', line: 5, comment: 'real one' },
        ],
        suggestions: [],
        nits: [],
        verdict: 'COMMENT',
        verdict_reason: '',
      }),
    );

    expect(review.critical).toHaveLength(1);
    expect(review.critical[0]?.comment).toBe('real one');
  });

  it('coerces string line numbers', () => {
    const review = parseReviewOutput(
      JSON.stringify({
        summary: 'String line numbers should still parse.',
        critical: [{ severity: 'high', file: 'a.ts', line: '42', comment: 'x' }],
        suggestions: [],
        nits: [],
        verdict: 'COMMENT',
        verdict_reason: '',
      }),
    );

    expect(review.critical[0]?.line).toBe(42);
  });

  it('defaults invalid verdicts to COMMENT', () => {
    const review = parseReviewOutput(
      JSON.stringify({
        summary: 'Unknown verdict from model.',
        critical: [],
        suggestions: [],
        nits: [],
        verdict: 'MAYBE',
        verdict_reason: '',
      }),
    );

    expect(review.verdict).toBe('COMMENT');
  });

  it('accepts lowercase verdicts', () => {
    const review = parseReviewOutput(
      JSON.stringify({
        summary: 'Lowercase verdict.',
        critical: [],
        suggestions: [],
        nits: [],
        verdict: 'approve',
        verdict_reason: '',
      }),
    );

    expect(review.verdict).toBe('APPROVE');
  });

  it('throws on missing summary', () => {
    expect(() =>
      parseReviewOutput(
        JSON.stringify({
          critical: [],
          suggestions: [],
          nits: [],
          verdict: 'APPROVE',
          verdict_reason: '',
        }),
      ),
    ).toThrow(/summary/);
  });

  it('throws on malformed JSON', () => {
    expect(() => parseReviewOutput('{ not json')).toThrow(/valid JSON/);
  });

  it('throws on non-object top-level JSON', () => {
    expect(() => parseReviewOutput('"a string"')).toThrow(/JSON object/);
  });

  it('forces REQUEST_CHANGES when critical findings exist and verdict is APPROVE', () => {
    const review = parseReviewOutput(
      JSON.stringify({
        summary: 'Critical issue but Claude approved.',
        critical: [{ severity: 'critical', file: 'a.ts', line: 1, comment: 'broken' }],
        suggestions: [],
        nits: [],
        verdict: 'APPROVE',
        verdict_reason: '',
      }),
    );
    expect(review.verdict).toBe('REQUEST_CHANGES');
  });

  it('forces REQUEST_CHANGES when critical findings exist and verdict is COMMENT', () => {
    const review = parseReviewOutput(
      JSON.stringify({
        summary: 'Critical issue with comment verdict.',
        critical: [{ severity: 'critical', file: 'a.ts', line: 1, comment: 'broken' }],
        suggestions: [],
        nits: [],
        verdict: 'COMMENT',
        verdict_reason: '',
      }),
    );
    expect(review.verdict).toBe('REQUEST_CHANGES');
  });

  it('preserves APPROVE when no critical findings', () => {
    const review = parseReviewOutput(
      JSON.stringify({
        summary: 'Suggestions only.',
        critical: [],
        suggestions: [{ severity: 'medium', file: 'a.ts', line: 1, comment: 'consider' }],
        nits: [],
        verdict: 'APPROVE',
        verdict_reason: '',
      }),
    );
    expect(review.verdict).toBe('APPROVE');
  });
});
