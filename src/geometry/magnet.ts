import type { Pt, Rect } from '../model/types';

interface AxisEdge {
  /** 垂直辺なら x、水平辺なら y */
  at: number;
  from: number;
  to: number;
}

function axisEdges(rooms: Pt[][]): { v: AxisEdge[]; h: AxisEdge[] } {
  const v: AxisEdge[] = [];
  const h: AxisEdge[] = [];
  for (const poly of rooms) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      if (a.x === b.x) v.push({ at: a.x, from: Math.min(a.y, b.y), to: Math.max(a.y, b.y) });
      else if (a.y === b.y) h.push({ at: a.y, from: Math.min(a.x, b.x), to: Math.max(a.x, b.x) });
    }
  }
  return { v, h };
}

const spans = (lo: number, hi: number, e: AxisEdge) => hi > e.from && lo < e.to;

/** 矩形の辺が近くの壁線から threshold 以内なら、ぴったり合わせるための移動量を返す */
export function magnetRect(r: Rect, rooms: Pt[][], threshold: number): { dx: number; dy: number } {
  const { v, h } = axisEdges(rooms);
  let dx = 0;
  let best = threshold + 1;
  for (const e of v) {
    if (!spans(r.y, r.y + r.h, e)) continue;
    for (const side of [r.x, r.x + r.w]) {
      const d = e.at - side;
      if (Math.abs(d) <= threshold && Math.abs(d) < best) {
        best = Math.abs(d);
        dx = d;
      }
    }
  }
  let dy = 0;
  best = threshold + 1;
  for (const e of h) {
    if (!spans(r.x, r.x + r.w, e)) continue;
    for (const side of [r.y, r.y + r.h]) {
      const d = e.at - side;
      if (Math.abs(d) <= threshold && Math.abs(d) < best) {
        best = Math.abs(d);
        dy = d;
      }
    }
  }
  return { dx, dy };
}

/** 点を最も近い壁線（threshold 以内）の上に乗せる。ドア・窓用。 */
export function magnetToWall(p: Pt, rooms: Pt[][], threshold: number): Pt {
  const { v, h } = axisEdges(rooms);
  let best = threshold + 1;
  let out = { ...p };
  for (const e of v) {
    const d = Math.abs(e.at - p.x);
    if (p.y >= e.from && p.y <= e.to && d <= threshold && d < best) {
      best = d;
      out = { x: e.at, y: p.y };
    }
  }
  for (const e of h) {
    const d = Math.abs(e.at - p.y);
    if (p.x >= e.from && p.x <= e.to && d <= threshold && d < best) {
      best = d;
      out = { x: p.x, y: e.at };
    }
  }
  return out;
}
