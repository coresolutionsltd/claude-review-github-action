import { isAbsolute, normalize } from 'node:path';
import {
  DEFAULT_COMMENT_IDENTIFIER,
  DEFAULT_MAX_TURNS,
  DEFAULT_MODEL,
  DEFAULT_OUTPUT_FILE,
  DEFAULT_REVIEW_INSTRUCTIONS_PATH,
} from './constants.js';
import type { InputMap, ParsedConfig } from './types.js';

const INTEGER_PATTERN = /^[0-9]+$/;

function trimmed(value: string | undefined, fallback: string): string {
  const trimmedValue = (value ?? '').trim();
  return trimmedValue === '' ? fallback : trimmedValue;
}

function parsePositiveInt(value: string | undefined, fallback: number, name: string): number {
  const trimmedValue = (value ?? '').trim();
  if (trimmedValue === '') {
    return fallback;
  }
  if (!INTEGER_PATTERN.test(trimmedValue)) {
    throw new Error(`${name} must be a positive integer, got "${value}"`);
  }
  const parsed = Number(trimmedValue);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer, got "${value}"`);
  }
  return parsed;
}

function boolPresent(value: string | undefined): boolean {
  return (value ?? '').trim() !== '';
}

function assertWorkspaceRelative(value: string, name: string): string {
  if (isAbsolute(value)) {
    throw new Error(`${name} must be a workspace-relative path, got absolute path "${value}"`);
  }
  const normalized = normalize(value);
  if (normalized.startsWith('..') || normalized.split(/[\\/]/).includes('..')) {
    throw new Error(`${name} must not escape the workspace, got "${value}"`);
  }
  return normalized;
}

export function parseInputs(inputs: InputMap): ParsedConfig {
  const hasOauthToken = boolPresent(inputs['claude-code-oauth-token']);
  const hasApiKey = boolPresent(inputs['anthropic-api-key']);

  if (!hasOauthToken && !hasApiKey) {
    throw new Error(
      'Either claude-code-oauth-token or anthropic-api-key must be provided.',
    );
  }
  if (hasOauthToken && hasApiKey) {
    throw new Error(
      'Provide exactly one of claude-code-oauth-token or anthropic-api-key, not both.',
    );
  }

  return {
    model: trimmed(inputs.model, DEFAULT_MODEL),
    maxTurns: parsePositiveInt(inputs['max-turns'], DEFAULT_MAX_TURNS, 'max-turns'),
    reviewInstructionsPath: assertWorkspaceRelative(
      trimmed(inputs['review-instructions-path'], DEFAULT_REVIEW_INSTRUCTIONS_PATH),
      'review-instructions-path',
    ),
    commentIdentifier: trimmed(inputs['comment-identifier'], DEFAULT_COMMENT_IDENTIFIER),
    outputFile: assertWorkspaceRelative(
      trimmed(inputs['output-file'], DEFAULT_OUTPUT_FILE),
      'output-file',
    ),
    hasOauthToken,
    hasApiKey,
  };
}
