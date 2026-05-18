import type { InlineFinding, RenderContext, ReviewOutput, ReviewVerdict } from '../types.js';
import { buildMarker } from '../github/markers.js';
import { SUMMARY_MARKER_KIND, REVIEW_MARKER_KIND } from '../constants.js';

const VERDICT_LABEL: Record<ReviewVerdict, string> = {
  APPROVE: '✅ Approve',
  COMMENT: '💬 Comment',
  REQUEST_CHANGES: '🔧 Request changes',
};

function renderFindings(title: string, findings: InlineFinding[]): string {
  if (findings.length === 0) {
    return '';
  }
  const lines = [`### ${title} (${findings.length})`, ''];
  for (const finding of findings) {
    const severity = finding.severity ? ` _(${finding.severity})_` : '';
    lines.push(`- **\`${finding.file}\`:${finding.line}**${severity} — ${finding.comment}`);
  }
  lines.push('');
  return lines.join('\n');
}

export function renderStickySummary(review: ReviewOutput, context: RenderContext): string {
  const marker = buildMarker(context.identifier, SUMMARY_MARKER_KIND);
  const lines: string[] = [marker, '', '## Claude PR Review', '', review.summary, ''];

  const verdictLine = `**Verdict:** ${VERDICT_LABEL[review.verdict]}`;
  lines.push(review.verdict_reason ? `${verdictLine} — ${review.verdict_reason}` : verdictLine);
  lines.push('');

  const critical = renderFindings('Critical', review.critical);
  const suggestions = renderFindings('Suggestions', review.suggestions);
  const nits = renderFindings('Nits', review.nits);

  if (critical) lines.push(critical);
  if (suggestions) lines.push(suggestions);
  if (nits) lines.push(nits);

  if (!critical && !suggestions && !nits) {
    lines.push('_No inline findings._', '');
  }

  lines.push(
    '---',
    `_Reviewed by Claude \`${context.model}\` • Updated ${context.generatedAt}_`,
  );

  return lines.join('\n');
}

export function renderReviewBody(review: ReviewOutput, context: RenderContext): string {
  const marker = buildMarker(context.identifier, REVIEW_MARKER_KIND);
  const lines: string[] = [
    marker,
    '',
    '## Claude PR Review',
    '',
    review.summary,
    '',
    `**Verdict:** ${VERDICT_LABEL[review.verdict]}${
      review.verdict_reason ? ` — ${review.verdict_reason}` : ''
    }`,
    '',
    `_Inline comments below. Full breakdown in the sticky summary above. Model: \`${context.model}\`._`,
  ];
  return lines.join('\n');
}
