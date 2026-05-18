import { describe, expect, it } from 'vitest';
import { buildMarker } from '../../src/github/markers.js';

describe('buildMarker', () => {
  it('builds an HTML comment with identifier and kind', () => {
    expect(buildMarker('kupe-claude-review', 'summary')).toBe(
      '<!-- kupe-claude-review:summary -->',
    );
  });

  it('uses pr-review kind for the review marker', () => {
    expect(buildMarker('kupe-claude-review', 'pr-review')).toBe(
      '<!-- kupe-claude-review:pr-review -->',
    );
  });

  it('honors custom identifiers so multiple actions can coexist', () => {
    expect(buildMarker('frontend-review', 'summary')).toBe(
      '<!-- frontend-review:summary -->',
    );
  });
});
