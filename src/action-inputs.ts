import type { InputMap } from './types.js';

export function getActionInputMap(): InputMap {
  const map: InputMap = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith('INPUT_')) {
      map[key.slice('INPUT_'.length).toLowerCase().replace(/_/g, '-')] = value;
    }
  }
  return map;
}
