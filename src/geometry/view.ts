import type { Pt } from '../model/types';

export interface ViewBox {
  x: number;
  y: number;
  scale: number;
}

export const MIN_SCALE = 0.08;
export const MAX_SCALE = 8;
export const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * 2 本指の操作から新しい表示を求める（座標は SVG 左上基準の画面 px）。
 * 開始時の中点の下にあった世界座標が、現在の中点の下に来るようにする。
 */
export function pinchView(start: ViewBox, s1: Pt, s2: Pt, c1: Pt, c2: Pt): ViewBox {
  const d0 = Math.hypot(s2.x - s1.x, s2.y - s1.y);
  const d1 = Math.hypot(c2.x - c1.x, c2.y - c1.y);
  const scale = d0 < 1 ? start.scale : clampScale(start.scale * (d1 / d0));
  const ms = mid(s1, s2);
  const mc = mid(c1, c2);
  const wx = start.x + ms.x / start.scale;
  const wy = start.y + ms.y / start.scale;
  return { scale, x: wx - mc.x / scale, y: wy - mc.y / scale };
}
