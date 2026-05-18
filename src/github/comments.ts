import { githubClient } from './client.js';
import { canWritePullRequestComments } from './permissions.js';
import { pullRequestRef, repoParts } from './context.js';

type IssueComment = {
  id: number;
  body?: string | null;
  updated_at?: string;
  created_at?: string;
};

export async function upsertStickyComment(marker: string, body: string): Promise<void> {
  if (!canWritePullRequestComments()) {
    return;
  }

  const octokit = githubClient();
  const repo = repoParts();
  const pr = pullRequestRef();
  if (!octokit || !repo || !pr) {
    return;
  }

  const comments = (await octokit.paginate(octokit.rest.issues.listComments, {
    owner: repo.owner,
    repo: repo.repo,
    issue_number: pr.number,
    per_page: 100,
  })) as IssueComment[];

  const existing = comments
    .filter((comment) => comment.body?.includes(marker))
    .sort((a, b) => {
      const left = new Date(a.updated_at ?? a.created_at ?? 0).getTime();
      const right = new Date(b.updated_at ?? b.created_at ?? 0).getTime();
      return left - right;
    })
    .at(-1);

  if (existing) {
    await octokit.rest.issues.updateComment({
      owner: repo.owner,
      repo: repo.repo,
      comment_id: existing.id,
      body,
    });
    return;
  }

  await octokit.rest.issues.createComment({
    owner: repo.owner,
    repo: repo.repo,
    issue_number: pr.number,
    body,
  });
}
