import * as core from '@actions/core';
import { getActionInputMap } from './action-inputs.js';
import { parseInputs } from './inputs.js';

export function preflightMain(): void {
  const config = parseInputs(getActionInputMap());

  core.setOutput('model', config.model);
  core.setOutput('max-turns', String(config.maxTurns));
  core.setOutput('output-file', config.outputFile);
  core.setOutput('review-instructions-path', config.reviewInstructionsPath);
  core.setOutput('comment-identifier', config.commentIdentifier);

  core.info(
    `Validated Claude review inputs ` +
      `(model=${config.model}, max-turns=${config.maxTurns}, ` +
      `output-file=${config.outputFile}, ` +
      `review-instructions-path=${config.reviewInstructionsPath})`,
  );
}

if (require.main === module) {
  try {
    preflightMain();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    core.setFailed(message);
  }
}
