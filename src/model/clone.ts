import type { Plan } from './types';

/**
 * 履歴用の複製。下絵の data URL（数百KB〜）は不変な文字列なので共有し、
 * それ以外を深くコピーする。
 */
export function clonePlan(p: Plan): Plan {
  const { underlay, ...rest } = p;
  const out: Plan = structuredClone(rest);
  if (underlay) out.underlay = { ...underlay };
  return out;
}
