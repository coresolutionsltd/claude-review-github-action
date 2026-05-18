import { readFileSync } from 'node:fs';

export type RepoCoords = { owner: string; repo: string };

export type PullRequestRef = {
  number: number;
  headSha: string;
};

export function repoParts(): RepoCoords | null {
  const repository = process.env.GITHUB_REPOSITORY;
  if (!repository || !repository.includes('/')) {
    return null;
  }
  const [owner, repo] = repository.split('/', 2);
  if (!owner || !repo) {
    return null;
  }
  return { owner, repo };
}

export function pullRequestRef(): PullRequestRef | null {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath) {
    return null;
  }
  try {
    const payload = JSON.parse(readFileSync(eventPath, 'utf8')) as {
      number?: number;
      pull_request?: { number?: number; head?: { sha?: string } };
    };
    const number = payload.pull_request?.number ?? payload.number;
    const headSha = payload.pull_request?.head?.sha;
    if (typeof number !== 'number' || !headSha) {
      return null;
    }
    return { number, headSha };
  } catch {
    return null;
  }
}
