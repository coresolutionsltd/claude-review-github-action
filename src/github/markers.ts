export function buildMarker(identifier: string, kind: 'summary' | 'pr-review'): string {
  return `<!-- ${identifier}:${kind} -->`;
}
