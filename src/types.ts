export type InputMap = Record<string, string | undefined>;

export type ParsedConfig = {
  model: string;
  maxTurns: number;
  reviewInstructionsPath: string;
  commentIdentifier: string;
  outputFile: string;
  hasOauthToken: boolean;
  hasApiKey: boolean;
};

export type ReviewSeverity = 'critical' | 'high' | 'medium' | 'low';

export type ReviewVerdict = 'APPROVE' | 'COMMENT' | 'REQUEST_CHANGES';

export type InlineFinding = {
  severity: ReviewSeverity;
  file: string;
  line: number;
  comment: string;
};

export type ReviewOutput = {
  summary: string;
  critical: InlineFinding[];
  suggestions: InlineFinding[];
  nits: InlineFinding[];
  verdict: ReviewVerdict;
  verdict_reason: string;
};

export type RenderContext = {
  model: string;
  identifier: string;
  generatedAt: string;
};
