import * as core from '@actions/core';
import { githubClient } from './client.js';
import { canWritePullRequestComments } from './permissions.js';
import { pullRequestRef, repoParts } from './context.js';
import type { InlineFinding, ReviewVerdict } from '../types.js';

type ListedReview = {
  id: number;
  state?: string;
  body?: string | null;
};

const REVIEW_EVENT: Record<ReviewVerdict, 'APPROVE' | 'COMMENT' | 'REQUEST_CHANGES'> = {
  APPROVE: 'APPROVE',
  COMMENT: 'COMMENT',
  REQUEST_CHANGES: 'REQUEST_CHANGES',
};

export type InlineComment = {
  path: string;
  line: number;
  body: string;
};

export function findingsToInlineComments(findings: InlineFinding[]): InlineComment[] {
  return findings
    .filter((finding) => finding.file && Number.isFinite(finding.line) && finding.line > 0)
    .map((finding) => ({
      path: finding.file,
      line: finding.line,
      body: finding.comment,
    }));
}

async function dismissPriorReviews(marker: string): Promise<void> {
  const octokit = githubClient();
  const repo = repoParts();
  const pr = pullRequestRef();
  if (!octokit || !repo || !pr) {
    return;
  }

  const reviews = (await octokit.paginate(octokit.rest.pulls.listReviews, {
    owner: repo.owner,
    repo: repo.repo,
    pull_number: pr.number,
    per_page: 100,
  })) as ListedReview[];

  const dismissable = reviews.filter(
    (review) =>
      review.body?.includes(marker) &&
      review.state !== 'DISMISSED' &&
      review.state !== 'PENDING',
  );

  for (const review of dismissable) {
    try {
      await octokit.rest.pulls.dismissReview({
        owner: repo.owner,
        repo: repo.repo,
        pull_number: pr.number,
        review_id: review.id,
        message: 'Superseded by a newer Claude review.',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      core.warning(`Failed to dismiss prior Claude review ${review.id}: ${message}`);
    }
  }
}

export async function submitReview(args: {
  marker: string;
  body: string;
  verdict: ReviewVerdict;
  inlineComments: InlineComment[];
}): Promise<void> {
  if (!canWritePullRequestComments()) {
    return;
  }

  const octokit = githubClient();
  const repo = repoParts();
  const pr = pullRequestRef();
  if (!octokit || !repo || !pr) {
    return;
  }

  await dismissPriorReviews(args.marker);

  const event = REVIEW_EVENT[args.verdict];

  try {
    await octokit.rest.pulls.createReview({
      owner: repo.owner,
      repo: repo.repo,
      pull_number: pr.number,
      commit_id: pr.headSha,
      body: args.body,
      event,
      comments: args.inlineComments,
    });
    return;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (args.inlineComments.length === 0) {
      throw new Error(`Failed to submit Claude PR review: ${message}`);
    }

    core.warning(
      `Failed to submit Claude PR review with inline comments (${message}). ` +
        'Retrying with summary only.',
    );

    try {
      await octokit.rest.pulls.createReview({
        owner: repo.owner,
        repo: repo.repo,
        pull_number: pr.number,
        commit_id: pr.headSha,
        body: args.body,
        event,
      });
    } catch (retryError) {
      const retryMessage = retryError instanceof Error ? retryError.message : String(retryError);
      throw new Error(
        `Failed to submit Claude PR review (with and without inline comments). ` +
          `First attempt: ${message}. Retry: ${retryMessage}`,
      );
    }
  }
}
