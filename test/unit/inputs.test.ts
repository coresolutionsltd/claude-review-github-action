import { describe, expect, it } from 'vitest';
import { parseInputs } from '../../src/inputs.js';
import {
  DEFAULT_COMMENT_IDENTIFIER,
  DEFAULT_MAX_TURNS,
  DEFAULT_MODEL,
  DEFAULT_OUTPUT_FILE,
  DEFAULT_REVIEW_INSTRUCTIONS_PATH,
} from '../../src/constants.js';

describe('parseInputs', () => {
  it('applies defaults when only auth is provided', () => {
    const config = parseInputs({ 'claude-code-oauth-token': 'token-abc' });

    expect(config.model).toBe(DEFAULT_MODEL);
    expect(config.maxTurns).toBe(DEFAULT_MAX_TURNS);
    expect(config.reviewInstructionsPath).toBe(DEFAULT_REVIEW_INSTRUCTIONS_PATH);
    expect(config.commentIdentifier).toBe(DEFAULT_COMMENT_IDENTIFIER);
    expect(config.outputFile).toBe(DEFAULT_OUTPUT_FILE);
    expect(config.hasOauthToken).toBe(true);
    expect(config.hasApiKey).toBe(false);
  });

  it('accepts api key as alternative auth', () => {
    const config = parseInputs({ 'anthropic-api-key': 'sk-fake' });
    expect(config.hasApiKey).toBe(true);
    expect(config.hasOauthToken).toBe(false);
  });

  it('honors caller-supplied overrides', () => {
    const config = parseInputs({
      'claude-code-oauth-token': 'token',
      model: 'claude-opus-4-7',
      'max-turns': '25',
      'review-instructions-path': '.github/review.md',
      'comment-identifier': 'custom',
      'output-file': 'review.json',
    });

    expect(config.model).toBe('claude-opus-4-7');
    expect(config.maxTurns).toBe(25);
    expect(config.reviewInstructionsPath).toBe('.github/review.md');
    expect(config.commentIdentifier).toBe('custom');
    expect(config.outputFile).toBe('review.json');
  });

  it('throws when neither auth path is provided', () => {
    expect(() => parseInputs({})).toThrow(/oauth-token or anthropic-api-key/);
  });

  it('throws when both auth paths are provided', () => {
    expect(() =>
      parseInputs({
        'claude-code-oauth-token': 'token',
        'anthropic-api-key': 'sk-fake',
      }),
    ).toThrow(/exactly one/);
  });

  it('throws on non-numeric max-turns', () => {
    expect(() =>
      parseInputs({ 'claude-code-oauth-token': 't', 'max-turns': 'banana' }),
    ).toThrow(/max-turns/);
  });

  it('throws on partially-numeric max-turns like 10abc', () => {
    expect(() =>
      parseInputs({ 'claude-code-oauth-token': 't', 'max-turns': '10abc' }),
    ).toThrow(/max-turns/);
  });

  it('throws on non-integer max-turns like 1.5', () => {
    expect(() =>
      parseInputs({ 'claude-code-oauth-token': 't', 'max-turns': '1.5' }),
    ).toThrow(/max-turns/);
  });

  it('throws on zero or negative max-turns', () => {
    expect(() =>
      parseInputs({ 'claude-code-oauth-token': 't', 'max-turns': '0' }),
    ).toThrow(/max-turns/);
    expect(() =>
      parseInputs({ 'claude-code-oauth-token': 't', 'max-turns': '-5' }),
    ).toThrow(/max-turns/);
  });

  it('treats whitespace-only values as empty', () => {
    expect(() => parseInputs({ 'claude-code-oauth-token': '   ' })).toThrow();
  });

  it('rejects absolute output-file paths', () => {
    expect(() =>
      parseInputs({
        'claude-code-oauth-token': 't',
        'output-file': '/etc/secrets.json',
      }),
    ).toThrow(/output-file.*absolute/);
  });

  it('rejects output-file with .. traversal', () => {
    expect(() =>
      parseInputs({
        'claude-code-oauth-token': 't',
        'output-file': '../escape.json',
      }),
    ).toThrow(/output-file.*escape/);
  });

  it('rejects review-instructions-path with .. traversal', () => {
    expect(() =>
      parseInputs({
        'claude-code-oauth-token': 't',
        'review-instructions-path': '../../etc/foo.md',
      }),
    ).toThrow(/review-instructions-path/);
  });
});
