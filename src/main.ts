import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import * as core from '@actions/core';

import { getActionInputMap } from './action-inputs.js';
import { parseInputs } from './inputs.js';
import { parseReviewOutput } from './review/schema.js';
import { renderReviewBody, renderStickySummary } from './render/review-comment.js';
import { buildMarker } from './github/markers.js';
import { upsertStickyComment } from './github/comments.js';
import { findingsToInlineComments, submitReview } from './github/reviews.js';
import { appendStepSummary } from './util/summary.js';
import { SUMMARY_MARKER_KIND, REVIEW_MARKER_KIND } from './constants.js';
import type { ReviewOutput } from './types.js';

function workspaceRoot(): string {
  return process.env.GITHUB_WORKSPACE || process.cwd();
}

function loadReviewOutput(outputFile: string): ReviewOutput {
  const root = resolve(workspaceRoot());
  const resolved = resolve(join(root, outputFile));
  // Defense in depth: inputs.ts already rejects absolute paths and ".." segments,
  // but re-verify after resolve in case the workspace path itself contains links.
  if (resolved !== root && !resolved.startsWith(root + sep)) {
    throw new Error(
      `output-file resolves outside the workspace root: ${resolved}`,
    );
  }
  if (!existsSync(resolved)) {
    throw new Error(
      `Claude did not produce a review output file at ${outputFile}. ` +
        'Check the Claude step logs for errors or rate-limit issues.',
    );
  }
  const raw = readFileSync(resolved, 'utf8');
  return parseReviewOutput(raw);
}

export async function main(): Promise<void> {
  const config = parseInputs(getActionInputMap());

  const review = loadReviewOutput(config.outputFile);
  const generatedAt = new Date().toISOString();
  const context = {
    model: config.model,
    identifier: config.commentIdentifier,
    generatedAt,
  };

  const summaryBody = renderStickySummary(review, context);
  const reviewBody = renderReviewBody(review, context);
  const summaryMarker = buildMarker(config.commentIdentifier, SUMMARY_MARKER_KIND);
  const reviewMarker = buildMarker(config.commentIdentifier, REVIEW_MARKER_KIND);

  appendStepSummary(summaryBody);

  await upsertStickyComment(summaryMarker, summaryBody);

  const inlineComments = findingsToInlineComments([
    ...review.critical,
    ...review.suggestions,
    ...review.nits,
  ]);

  await submitReview({
    marker: reviewMarker,
    body: reviewBody,
    verdict: review.verdict,
    inlineComments,
  });

  core.setOutput('verdict', review.verdict);
  core.setOutput('verdict-reason', review.verdict_reason);
  core.setOutput('critical-count', String(review.critical.length));
  core.setOutput('suggestion-count', String(review.suggestions.length));
  core.setOutput('nit-count', String(review.nits.length));

  core.info(
    `Posted Claude review (verdict=${review.verdict}, ` +
      `critical=${review.critical.length}, ` +
      `suggestions=${review.suggestions.length}, ` +
      `nits=${review.nits.length})`,
  );
}

if (require.main === module) {
  void main().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    core.setFailed(message);
  });
}
