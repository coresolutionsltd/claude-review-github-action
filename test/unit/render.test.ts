import { describe, expect, it } from 'vitest';
import { renderReviewBody, renderStickySummary } from '../../src/render/review-comment.js';
import type { RenderContext, ReviewOutput } from '../../src/types.js';

const context: RenderContext = {
  model: 'claude-sonnet-4-6',
  identifier: 'kupe-claude-review',
  generatedAt: '2026-05-17T10:00:00Z',
};

function review(overrides: Partial<ReviewOutput> = {}): ReviewOutput {
  return {
    summary: 'Targeted fix. Looks correct.',
    critical: [],
    suggestions: [],
    nits: [],
    verdict: 'APPROVE',
    verdict_reason: 'Clean',
    ...overrides,
  };
}

describe('renderStickySummary', () => {
  it('includes the marker, summary, and verdict', () => {
    const body = renderStickySummary(review(), context);
    expect(body).toContain('<!-- kupe-claude-review:summary -->');
    expect(body).toContain('Targeted fix. Looks correct.');
    expect(body).toContain('✅ Approve');
    expect(body).toContain('claude-sonnet-4-6');
    expect(body).toContain('2026-05-17T10:00:00Z');
  });

  it('says no inline findings when all arrays empty', () => {
    const body = renderStickySummary(review(), context);
    expect(body).toContain('_No inline findings._');
  });

  it('renders critical findings with file:line and severity', () => {
    const body = renderStickySummary(
      review({
        critical: [
          { severity: 'high', file: 'src/a.ts', line: 42, comment: 'null deref' },
        ],
        verdict: 'REQUEST_CHANGES',
        verdict_reason: 'null deref blocks merge',
      }),
      context,
    );
    expect(body).toContain('### Critical (1)');
    expect(body).toContain('**`src/a.ts`:42**');
    expect(body).toContain('_(high)_');
    expect(body).toContain('null deref');
    expect(body).toContain('🔧 Request changes');
  });

  it('renders all three sections when populated', () => {
    const body = renderStickySummary(
      review({
        critical: [
          { severity: 'critical', file: 'a.ts', line: 1, comment: 'one' },
        ],
        suggestions: [
          { severity: 'medium', file: 'b.ts', line: 2, comment: 'two' },
        ],
        nits: [{ severity: 'low', file: 'c.ts', line: 3, comment: 'three' }],
        verdict: 'COMMENT',
        verdict_reason: '',
      }),
      context,
    );
    expect(body).toContain('### Critical (1)');
    expect(body).toContain('### Suggestions (1)');
    expect(body).toContain('### Nits (1)');
    expect(body).not.toContain('_No inline findings._');
  });

  it('omits verdict reason when empty', () => {
    const body = renderStickySummary(review({ verdict_reason: '' }), context);
    expect(body).toMatch(/\*\*Verdict:\*\* ✅ Approve\s*$/m);
  });
});

describe('renderReviewBody', () => {
  it('uses the pr-review marker (distinct from summary)', () => {
    const body = renderReviewBody(review(), context);
    expect(body).toContain('<!-- kupe-claude-review:pr-review -->');
    expect(body).not.toContain('<!-- kupe-claude-review:summary -->');
  });

  it('includes summary and verdict', () => {
    const body = renderReviewBody(
      review({ verdict: 'COMMENT', verdict_reason: 'missing tests' }),
      context,
    );
    expect(body).toContain('Targeted fix. Looks correct.');
    expect(body).toContain('💬 Comment');
    expect(body).toContain('missing tests');
  });
});
