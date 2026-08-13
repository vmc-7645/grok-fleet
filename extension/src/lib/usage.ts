// Token totals from summary/signals. SuperGrok is subscription-billed, so
// we do not invent an API-rate dollar figure.

export interface Usage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  contextTokens?: number;
}

export function totalTokens(u: Usage): number {
  if (u.contextTokens && u.contextTokens > 0) return u.contextTokens;
  return (
    u.inputTokens + u.outputTokens + u.cacheReadTokens + u.cacheWriteTokens
  );
}

export function fmtTokens(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}k`;
  return String(n);
}
