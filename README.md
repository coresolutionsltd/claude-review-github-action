# Claude PR Review GitHub Action

GitHub Action that runs a Claude-powered pull request review, posts a single sticky summary comment that updates in place on every push, and submits a dismiss-and-resubmit PR review with inline comments on changed lines.

Wraps [`anthropics/claude-code-action`](https://github.com/anthropics/claude-code-action) so reviews run against Claude Pro/Max subscription quota via OAuth, with paid `ANTHROPIC_API_KEY` as an alternative. The action does not post comments via Claude — Claude writes a structured JSON review to a file, and this action delivers it as a single PR comment plus a formal GitHub review.

<!-- toc -->

* [What it does](#what-it-does)
* [Usage](#usage)
* [Customising the review for your repo](#customising-the-review-for-your-repo)
  * [Examples](#examples)
* [Authentication](#authentication)
* [Choosing a model](#choosing-a-model)
* [Inputs](#inputs)
* [Outputs](#outputs)
* [Permissions](#permissions)
* [Sticky behaviour](#sticky-behaviour)
* [Triggers and concurrency](#triggers-and-concurrency)
* [Development](#development)

<!-- tocstop -->

## What it does

For each PR run:

1. Validates auth inputs and resolves model/turn limits.
2. Invokes [`anthropics/claude-code-action`](https://github.com/anthropics/claude-code-action) with a short orchestration prompt that points Claude at:
   * the default review brief shipped with this action ([`src/prompt/claude-review.md`](src/prompt/claude-review.md)),
   * the consumer repo's optional `.github/claude-review.md` (if present),
   * the repo's `CLAUDE.md` (if present),
   * and the output JSON path Claude must write to.
3. Reads Claude's structured JSON output and posts:
   * A single **sticky summary comment** on the PR (replaces itself on re-runs).
   * A formal **GitHub PR review** with inline comments on changed lines, dismissing the previous Claude review.

Reviews carry a verdict of `APPROVE`, `COMMENT`, or `REQUEST_CHANGES`, exposed as an action output so callers can gate merges or downstream steps.

## Usage

In a consuming repository:

```yaml
name: Claude PR Review

on:
  pull_request:
    types: [opened, reopened, ready_for_review, synchronize]

concurrency:
  group: claude-review-${{ github.event.pull_request.number }}
  cancel-in-progress: true

permissions:
  contents: read
  pull-requests: write
  issues: write

jobs:
  review:
    if: github.event.pull_request.draft == false
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@8e8c483db84b4bee98b60c0593521ed34d9990e8 # v6.0.1
        with:
          fetch-depth: 0
      - uses: kupecloud/claude-review-github-action@<full-commit-sha>
        with:
          claude-code-oauth-token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}
```

Pin every consumer reference to a full commit SHA, matching the convention in [`github-workflows`](https://github.com/kupecloud/github-workflows).

## Customising the review for your repo

The action's default review brief lives in [`src/prompt/claude-review.md`](src/prompt/claude-review.md). It's intentionally generic — it covers correctness, security, tests, breaking changes, and conventions in a stack-agnostic way.

To add repo-specific guidance, create a **`claude-review.md`** in your repo at:

```
.github/claude-review.md
```

**Same filename, different file:**

* `src/prompt/claude-review.md` (this repo) — the universal default brief. Read it to understand what the action checks out of the box.
* `.github/claude-review.md` (your repo) — your repo-specific additions. Optional. Read on top of the default at review time; your guidance wins on conflict.

If the file doesn't exist in the consuming repo, the default brief alone is used. If it does exist, Claude reads both and applies them together.

This follows GitHub's established convention for tool-specific automation config: `.github/dependabot.yml`, `.github/renovate.json`, `.github/labeler.yml`, etc.

Keep your override file **short**. The default already covers the universal stuff. Use the override only for things the default cannot know — language-specific priorities, files to ignore, conventions specific to this repo.

To use a different filename or location, set the [`review-instructions-path`](#inputs) input.

### Examples

These are minimal, realistic examples. Copy and adapt for your repo.

**Go repo** (`.github/claude-review.md`):

```markdown
# Review priorities for this repo

## Go-specific

- Error wrapping: every returned error should wrap underlying errors with
  `fmt.Errorf("...: %w", err)` so callers can use `errors.Is` / `errors.As`.
- Context propagation: any function taking a `context.Context` must pass it
  through to downstream calls. Flag missing context plumbing.
- Race conditions: shared mutable state needs mutex or channel protection. Be
  alert to goroutine launches inside loops capturing the loop variable.
- Table-driven tests are expected for any new exported function.

## Skip

- Generated code under `pkg/gen/` and any file with `// Code generated` headers.
- Vendor directory under `vendor/`.

## Conventions

- Commit messages must use single-line conventional commits (`feat:`, `fix:`, etc.).
  No multi-line bodies.
```

**TypeScript / React frontend** (`.github/claude-review.md`):

```markdown
# Review priorities for this repo

## TypeScript / React

- Accessibility: aria attributes on interactive elements, keyboard navigation
  for custom controls, visible focus states.
- Hook dependencies: `useEffect` / `useMemo` / `useCallback` deps arrays must
  be honest. Flag missing or stale entries.
- Type safety: `any` is a smell; prefer `unknown` with narrowing, or a real
  type. Flag escapes to `as` casts unless clearly justified.
- Tailwind classes should go through the `cn()` helper rather than inline
  conditional strings.

## Skip

- Snapshot files under `__snapshots__/`.
- Generated `.d.ts` files.

## Tests

- New components need at least one rendering test plus interaction tests for
  any handlers.
```

**Helm chart repo** (`.github/claude-review.md`):

```markdown
# Review priorities for this repo

## Chart-specific

- `values.yaml` changes that remove or rename keys are breaking. Flag unless
  the chart version is being bumped to a new major.
- Template changes that alter resource names or labels can orphan existing
  resources on upgrade. Flag.
- `Chart.yaml` `appVersion` should track the upstream image tag if the chart
  bundles one.
- Resources that need a service account must specify one explicitly; never
  rely on the namespace default.

## Skip

- Generated `templates/_helpers.tpl` artifacts.
- The `crds/` directory unless the PR is explicitly bumping CRDs.

## Conventions

- All Kubernetes labels use the `kupe.cloud/` domain, not `app.kubernetes.io/`.
- PDBs are disabled via chart values for dev clusters, not removed from templates.
```

**Operator / controller repo** (`.github/claude-review.md`):

```markdown
# Review priorities for this repo

## Controller-specific

- Reconcile loop changes: confirm idempotency and that error paths trigger
  requeue rather than panic.
- Status writes on CRDs must use `Client.Patch` with `client.MergeFrom`, never
  `Client.Update` (the latter sends status back through CRD validation and
  fails on Argo CD `Application` objects).
- Owner references on created objects so cleanup cascades on parent delete.
- Watches and predicates: any new watch should have a predicate filter to
  avoid unnecessary reconciles on noisy events.

## Skip

- Generated DeepCopy methods (`zz_generated.*.go`).

## Conventions

- All custom labels use the `kupe.cloud/` domain.
```

## Authentication

Provide **exactly one** of:

* `claude-code-oauth-token` — generated with `claude setup-token` locally. Uses Claude Pro/Max subscription quota. **Recommended for the kupe org default.**
* `anthropic-api-key` — paid per-token Anthropic API key. Use when predictable billing matters more than subscription quota.

Both must be stored as GitHub Actions secrets — never inline them.

**OAuth (subscription) tradeoffs**

* The token is tied to the user account that ran `claude setup-token`. If that user leaves or rotates the token, the action breaks until a new token is provided.
* Subscription quota is shared with your interactive Claude Code CLI usage. Heavy automation across many repos can throttle your local sessions.
* Recommended for: pilots, personal repos, low-volume team automation.

**API key tradeoffs**

* No shared bucket — no risk of throttling interactive usage.
* Per-token billing, no weekly caps.
* Cheaper than you'd think: a single PR review on Sonnet 4.6 typically runs ~10k input + ~2k output tokens, ~$0.06/review. 50 reviews/week ≈ $12/month.
* Recommended for: shared team repos with regular automation, or once OAuth becomes a coupling problem.

If both inputs are provided, `claude-code-action` picks one — don't rely on the precedence. Set exactly the one you want to use.

## Choosing a model

Default is `claude-sonnet-4-6` — the right balance of quality and cost for PR review.

| Model | When to choose it |
| --- | --- |
| `claude-sonnet-4-6` (default) | Standard PR review. Strong code understanding, fast, ~$0.06/review on API. |
| `claude-opus-4-7` | Architecture-heavy or security-sensitive PRs where you want deeper analysis. ~5x the token cost (~$0.30/review on API). |
| `claude-haiku-4-5` | High-volume / low-stakes review. Fastest and cheapest but weaker on nuanced code analysis. |

Override per repo via the `model` input:

```yaml
- uses: kupecloud/claude-review-github-action@<sha>
  with:
    claude-code-oauth-token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}
    model: claude-opus-4-7
```

Subscription quota costs differ — Pro/Max have separate weekly caps for Opus vs Sonnet. Opus burns the Opus cap fast; on Pro, you may hit weekly limits with regular Opus reviews. Stick with Sonnet for routine reviews; reach for Opus selectively.

<!-- action-docs-inputs source="action.yml" -->
## Inputs

| name | description | required | default |
| --- | --- | --- | --- |
| `claude-code-oauth-token` | <p>OAuth token from <code>claude setup-token</code>. Uses your Claude Pro/Max subscription quota. Required if <code>anthropic-api-key</code> is not provided.</p> | `false` | `""` |
| `anthropic-api-key` | <p>Anthropic API key (paid per-token). Required if <code>claude-code-oauth-token</code> is not provided.</p> | `false` | `""` |
| `model` | <p>Claude model to use for the review.</p> | `false` | `claude-sonnet-4-6` |
| `max-turns` | <p>Maximum tool-use turns Claude may take while reviewing.</p> | `false` | `15` |
| `review-instructions-path` | <p>Path within the consuming repository to optional repo-specific review guidance. Edit this file in your repo to extend the default review brief; missing files are tolerated.</p> | `false` | `.github/claude-review.md` |
| `comment-identifier` | <p>Marker prefix used to identify this action's sticky summary comment and submitted PR review so re-runs update in place rather than creating new comments.</p> | `false` | `kupe-claude-review` |
| `output-file` | <p>Path (relative to the repository workspace) where Claude writes its structured review JSON. Read back by the post step.</p> | `false` | `.claude-review-output.json` |
<!-- action-docs-inputs source="action.yml" -->

<!-- action-docs-outputs source="action.yml" -->
## Outputs

| name | description |
| --- | --- |
| `verdict` | <p>APPROVE, COMMENT, or REQUEST_CHANGES.</p> |
| `verdict-reason` | <p>Short reason for the verdict.</p> |
| `critical-count` | <p>Number of critical findings.</p> |
| `suggestion-count` | <p>Number of suggestion findings.</p> |
| `nit-count` | <p>Number of nit findings.</p> |
<!-- action-docs-outputs source="action.yml" -->

## Permissions

The consuming workflow needs at least:

```yaml
permissions:
  contents: read
  pull-requests: write
  issues: write
```

* `pull-requests: write` — required to submit the PR review.
* `issues: write` — required to manage the sticky summary comment (PR comments are issue comments to the GitHub API).
* `contents: read` — required for `actions/checkout` and Claude reading repo files.

## Sticky behaviour

* The **summary comment** is identified by an HTML marker (`<!-- kupe-claude-review:summary -->`). The post step finds and updates the existing comment in place; one comment per PR, always reflecting the latest commit.
* The **PR review** carries a separate marker in its body (`<!-- kupe-claude-review:pr-review -->`). On each run, prior reviews carrying that marker are dismissed, then a fresh review is submitted. Inline comments are anchored to the head commit of the current run.

Both markers are derived from `comment-identifier`, so multiple Claude-driven actions can coexist on the same PR without overwriting each other.

## Triggers and concurrency

The recommended trigger set is `opened`, `reopened`, `ready_for_review`, and `synchronize`, gated by `if: github.event.pull_request.draft == false`. That means:

* Drafts are skipped — `opened` and `synchronize` still fire for draft PRs, but the `if` guard suppresses the review job until the PR is non-draft.
* Non-draft PRs get their first review when they are opened (`opened`) or, for PRs that started as drafts, when marked ready for review (`ready_for_review`).
* Reopened PRs get re-reviewed (`reopened`).
* Subsequent pushes to a non-draft PR trigger a re-review (`synchronize`), updating the sticky comment in place.

Wrap the job in a `concurrency` group keyed on the PR number with `cancel-in-progress: true` to avoid stacking reviews when commits land quickly.

## Development

```bash
npm install
npm run lint:types
npm test
npm run build
```

`npm run build` produces the bundled distribution under `dist/`. The `dist/` directory is committed so consumers can pin a SHA. After changing source, rebuild and commit `dist/` together with the source change.

```bash
npm run verify:dist
```

Fails if `dist/` is missing or out of sync with the committed source — runs in CI to catch unbuilt changes.
