import type { Furniture, Pt, Rect } from '../model/types';

const EPS = 1e-6;
/** 1帖（中京間〜江戸間の不動産表記）= 1.62㎡ */
export const TATAMI_M2 = 1.62;

/** 回転を反映した家具の外形（軸平行矩形） */
export function footprint(f: Pick<Furniture, 'w' | 'd' | 'x' | 'y' | 'rot'>): Rect {
  const swap = f.rot === 90 || f.rot === 270;
  const w = swap ? f.d : f.w;
  const h = swap ? f.w : f.d;
  return { x: f.x - w / 2, y: f.y - h / 2, w, h };
}

/** 面積を持って重なるときだけ true（辺が接するだけは false） */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w - EPS &&
    b.x < a.x + a.w - EPS &&
    a.y < b.y + b.h - EPS &&
    b.y < a.y + a.h - EPS
  );
}

export function rectPolygon(r: Rect): Pt[] {
  return [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    { x: r.x, y: r.y + r.h },
  ];
}

/** 多角形の面積（㎡）。座標は cm。 */
export function polygonArea(points: Pt[]): number {
  let s = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2 / 10000;
}

export const toTatami = (m2: number): number => m2 / TATAMI_M2;

export function polygonBounds(points: Pt[]): Rect {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** 面積重心（縮退時は頂点平均） */
export function polygonCentroid(points: Pt[]): Pt {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    const c = p.x * q.y - q.x * p.y;
    a += c;
    cx += (p.x + q.x) * c;
    cy += (p.y + q.y) * c;
  }
  if (Math.abs(a) < EPS) {
    const n = points.length || 1;
    return {
      x: points.reduce((s, p) => s + p.x, 0) / n,
      y: points.reduce((s, p) => s + p.y, 0) / n,
    };
  }
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

function onSegment(p: Pt, a: Pt, b: Pt): boolean {
  const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  if (Math.abs(cross) > 1e-3) return false;
  return (
    p.x >= Math.min(a.x, b.x) - EPS &&
    p.x <= Math.max(a.x, b.x) + EPS &&
    p.y >= Math.min(a.y, b.y) - EPS &&
    p.y <= Math.max(a.y, b.y) + EPS
  );
}

/** 辺上は内側扱い */
export function pointInPolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (onSegment(p, a, b)) return true;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * 矩形がいずれか 1 つの部屋に完全に収まっているか（壁をまたぐ配置は不可）。
 * 矩形内を最大 10cm 間隔で標本化して判定する。
 */
export function isInsideFloor(r: Rect, rooms: Pt[][]): boolean {
  const inset = 0.5;
  const x0 = r.x + inset;
  const y0 = r.y + inset;
  const w = Math.max(0, r.w - inset * 2);
  const h = Math.max(0, r.h - inset * 2);
  const nx = Math.max(1, Math.ceil(w / 10));
  const ny = Math.max(1, Math.ceil(h / 10));
  const samples: Pt[] = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) samples.push({ x: x0 + (w * i) / nx, y: y0 + (h * j) / ny });
  return rooms.some((poly) => samples.every((p) => pointInPolygon(p, poly)));
}

export interface WallDistances {
  left: number | null;
  right: number | null;
  top: number | null;
  bottom: number | null;
}

/** 矩形の各辺の中央から、その方向で最初にぶつかる壁（部屋の辺）までの距離 */
export function wallDistances(r: Rect, rooms: Pt[][]): WallDistances {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const res: WallDistances = { left: null, right: null, top: null, bottom: null };
  const take = (k: keyof WallDistances, d: number) => {
    if (d < -0.01) return;
    const v = Math.max(0, d);
    if (res[k] === null || v < (res[k] as number)) res[k] = v;
  };
  for (const poly of rooms) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      // 水平レイ（y = cy）との交点
      if (Math.abs(a.y - b.y) > EPS && cy >= Math.min(a.y, b.y) - EPS && cy <= Math.max(a.y, b.y) + EPS) {
        const x = a.x + ((cy - a.y) * (b.x - a.x)) / (b.y - a.y);
        take('left', r.x - x);
        take('right', x - (r.x + r.w));
      }
      // 垂直レイ（x = cx）との交点
      if (Math.abs(a.x - b.x) > EPS && cx >= Math.min(a.x, b.x) - EPS && cx <= Math.max(a.x, b.x) + EPS) {
        const y = a.y + ((cx - a.x) * (b.y - a.y)) / (b.x - a.x);
        take('top', r.y - y);
        take('bottom', y - (r.y + r.h));
      }
    }
  }
  for (const k of Object.keys(res) as (keyof WallDistances)[]) {
    if (res[k] !== null) res[k] = Math.round((res[k] as number) * 10) / 10;
  }
  return res;
}

export const snap = (v: number, grid: number): number => (grid > 0 ? Math.round(v / grid) * grid : v);

/** 画像上の 2 点（px）と、その実寸（cm）から 1px あたりの cm を求める */
export function cmPerPxFromTwoPoints(a: Pt, b: Pt, realCm: number): number | null {
  const px = Math.hypot(b.x - a.x, b.y - a.y);
  if (px < EPS || !(realCm > 0)) return null;
  return realCm / px;
}

/** i 番目の辺（points[i] → points[i+1]）を、点 p を通るように法線方向へ平行移動する */
export function moveEdge(points: Pt[], i: number, p: Pt): Pt[] {
  const n = points.length;
  const j = (i + 1) % n;
  const a = points[i];
  const b = points[j];
  const out = points.map((q) => ({ ...q }));
  if (Math.abs(a.x - b.x) < EPS) {
    out[i].x = p.x;
    out[j].x = p.x;
  } else if (Math.abs(a.y - b.y) < EPS) {
    out[i].y = p.y;
    out[j].y = p.y;
  } else {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    const t = (p.x - a.x) * nx + (p.y - a.y) * ny;
    out[i] = { x: a.x + nx * t, y: a.y + ny * t };
    out[j] = { x: b.x + nx * t, y: b.y + ny * t };
  }
  return out;
}

export function translatePoints(points: Pt[], dx: number, dy: number): Pt[] {
  return points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
}

/** 外接矩形の中心を軸に、時計回りに 90° 回す（画面座標は y が下向き） */
export function rotatePolygon90(points: Pt[]): Pt[] {
  const b = polygonBounds(points);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const r = (v: number) => Math.round(v * 10) / 10;
  return points.map((p) => ({ x: r(cx - (p.y - cy)), y: r(cy + (p.x - cx)) }));
}
