import { footprint, isInsideFloor, rectsOverlap } from '../geometry/geometry';
import { newId } from './id';
import type { Furniture, Plan, Rotation } from './types';

export const nextRotation = (r: Rotation): Rotation => (((r + 90) % 360) as Rotation);

export const rotateFurniture = (f: Furniture): Furniture => ({ ...f, rot: nextRotation(f.rot) });

export const duplicateFurniture = (f: Furniture): Furniture => ({
  ...f,
  id: newId('f'),
  x: f.x + 20,
  y: f.y + 20,
});

export interface Issue {
  overlap: boolean;
  outside: boolean;
}

/** 家具ごとの問題（他の家具との重なり、床からのはみ出し） */
export function findIssues(plan: Plan): Map<string, Issue> {
  const floors = plan.rooms.filter((r) => r.kind !== 'balcony').map((r) => r.points);
  const rects = plan.furniture.map((f) => ({ id: f.id, r: footprint(f) }));
  const out = new Map<string, Issue>();
  for (const { id, r } of rects) {
    out.set(id, { overlap: false, outside: !isInsideFloor(r, floors) });
  }
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      if (rectsOverlap(rects[i].r, rects[j].r)) {
        out.get(rects[i].id)!.overlap = true;
        out.get(rects[j].id)!.overlap = true;
      }
    }
  }
  return out;
}
