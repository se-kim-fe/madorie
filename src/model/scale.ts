import { polygonArea, polygonBounds, TATAMI_M2 } from '../geometry/geometry';
import { clonePlan } from './clone';
import type { Plan, Pt } from './types';

const r1 = (v: number) => Math.round(v * 10) / 10;

/**
 * 図面全体を origin を中心に k 倍する。
 * 部屋・建具・下絵は図面と一緒に伸縮し、家具は実寸のまま位置だけ追従する。
 */
export function scalePlan(plan: Plan, k: number, origin: Pt): Plan {
  const p = clonePlan(plan);
  const sx = (x: number) => r1(origin.x + (x - origin.x) * k);
  const sy = (y: number) => r1(origin.y + (y - origin.y) * k);
  for (const r of p.rooms) r.points = r.points.map((q) => ({ x: sx(q.x), y: sy(q.y) }));
  for (const o of p.openings) {
    o.x = sx(o.x);
    o.y = sy(o.y);
    o.length = r1(o.length * k);
  }
  for (const f of p.furniture) {
    f.x = sx(f.x);
    f.y = sy(f.y);
  }
  if (p.underlay) {
    p.underlay.x = sx(p.underlay.x);
    p.underlay.y = sy(p.underlay.y);
    p.underlay.cmPerPx *= k;
  }
  return p;
}

/** 指定した部屋が tatami 帖になるように図面全体の縮尺を合わせる */
export function calibrateByTatami(plan: Plan, roomId: string, tatami: number): Plan | null {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room || !(tatami > 0) || !Number.isFinite(tatami)) return null;
  const current = polygonArea(room.points);
  if (!(current > 0)) return null;
  const k = Math.sqrt((tatami * TATAMI_M2) / current);
  const b = polygonBounds(room.points);
  const origin = plan.underlay ? { x: plan.underlay.x, y: plan.underlay.y } : { x: b.x, y: b.y };
  return scalePlan(plan, k, origin);
}
