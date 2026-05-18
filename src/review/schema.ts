import type { InlineFinding, ReviewOutput, ReviewSeverity, ReviewVerdict } from '../types.js';

const VERDICTS: ReviewVerdict[] = ['APPROVE', 'COMMENT', 'REQUEST_CHANGES'];
const SEVERITIES: ReviewSeverity[] = ['critical', 'high', 'medium', 'low'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSeverity(value: unknown, fallback: ReviewSeverity): ReviewSeverity {
  if (typeof value !== 'string') {
    return fallback;
  }
  const lower = value.toLowerCase() as ReviewSeverity;
  return SEVERITIES.includes(lower) ? lower : fallback;
}

function parseFinding(value: unknown, fallbackSeverity: ReviewSeverity): InlineFinding | null {
  if (!isRecord(value)) {
    return null;
  }
  const file = typeof value.file === 'string' ? value.file.trim() : '';
  const lineRaw = value.line;
  const line = typeof lineRaw === 'number' ? Math.floor(lineRaw) : Number.parseInt(String(lineRaw ?? ''), 10);
  const comment = typeof value.comment === 'string' ? value.comment.trim() : '';
  if (!file || !Number.isFinite(line) || line <= 0 || !comment) {
    return null;
  }
  return {
    severity: parseSeverity(value.severity, fallbackSeverity),
    file,
    line,
    comment,
  };
}

function parseFindings(value: unknown, fallbackSeverity: ReviewSeverity): InlineFinding[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const out: InlineFinding[] = [];
  for (const item of value) {
    const finding = parseFinding(item, fallbackSeverity);
    if (finding) {
      out.push(finding);
    }
  }
  return out;
}

function parseVerdict(value: unknown): ReviewVerdict {
  if (typeof value !== 'string') {
    return 'COMMENT';
  }
  const upper = value.toUpperCase() as ReviewVerdict;
  return VERDICTS.includes(upper) ? upper : 'COMMENT';
}

export function parseReviewOutput(raw: string): ReviewOutput {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Claude review output is not valid JSON: ${message}`);
  }

  if (!isRecord(json)) {
    throw new Error('Claude review output must be a JSON object.');
  }

  const summary = typeof json.summary === 'string' ? json.summary.trim() : '';
  if (!summary) {
    throw new Error('Claude review output is missing "summary".');
  }

  const verdictReason = typeof json.verdict_reason === 'string' ? json.verdict_reason.trim() : '';

  const critical = parseFindings(json.critical, 'high');
  const suggestions = parseFindings(json.suggestions, 'medium');
  const nits = parseFindings(json.nits, 'low');

  // Findings are the source of truth for blocking. If Claude emits critical
  // findings with a non-blocking verdict, force REQUEST_CHANGES so the action
  // never silently downgrades a blocking review.
  let verdict = parseVerdict(json.verdict);
  if (critical.length > 0 && verdict !== 'REQUEST_CHANGES') {
    verdict = 'REQUEST_CHANGES';
  }

  return {
    summary,
    critical,
    suggestions,
    nits,
    verdict,
    verdict_reason: verdictReason,
  };
}
