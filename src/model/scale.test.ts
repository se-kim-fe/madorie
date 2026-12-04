import { describe, expect, it } from 'vitest';
import { calibrateByTatami, scalePlan } from './scale';
import { polygonArea, rectPolygon, toTatami } from '../geometry/geometry';
import type { Plan } from './types';

const base = (): Plan => ({
  rooms: [
    { id: 'a', name: '洋室', kind: 'room', points: rectPolygon({ x: 100, y: 100, w: 200, h: 300 }) },
    { id: 'b', name: 'LDK', kind: 'ldk', points: rectPolygon({ x: 300, y: 100, w: 400, h: 300 }) },
  ],
  openings: [{ id: 'o', kind: 'door', x: 200, y: 100, length: 60, rot: 0 }],
  furniture: [{ id: 'f', icon: 'bed', name: 'ベッド', w: 97, d: 195, x: 200, y: 250, rot: 0, color: '#ffffff' }],
  underlay: { src: 'data:image/png;base64,AA', pxW: 1000, pxH: 800, x: 0, y: 0, cmPerPx: 1, opacity: 0.5, visible: true },
});

describe('scalePlan', () => {
  it('部屋・建具・下絵を原点基準で拡大し、家具は位置だけ動かす', () => {
    const p = scalePlan(base(), 2, { x: 0, y: 0 });
    expect(p.rooms[0].points[0]).toEqual({ x: 200, y: 200 });
    expect(p.rooms[0].points[2]).toEqual({ x: 600, y: 800 });
    expect(p.openings[0]).toMatchObject({ x: 400, y: 200, length: 120 });
    expect(p.underlay!.cmPerPx).toBe(2);
    expect(p.furniture[0]).toMatchObject({ x: 400, y: 500, w: 97, d: 195 });
  });
  it('元の plan は変更しない', () => {
    const b = base();
    scalePlan(b, 2, { x: 0, y: 0 });
    expect(b.rooms[0].points[0]).toEqual({ x: 100, y: 100 });
  });
});

describe('calibrateByTatami', () => {
  it('指定した部屋が指定の帖数になるよう全体を拡縮する', () => {
    const p = calibrateByTatami(base(), 'a', 6)!;
    expect(toTatami(polygonArea(p.rooms[0].points))).toBeCloseTo(6, 1);
    // 他の部屋も同じ倍率（面積比は保たれる）
    const ratio = polygonArea(p.rooms[1].points) / polygonArea(p.rooms[0].points);
    expect(ratio).toBeCloseTo(2, 2);
  });
  it('下絵があれば下絵の左上を基準にする', () => {
    const b = base();
    b.underlay!.x = 100;
    b.underlay!.y = 100;
    const p = calibrateByTatami(b, 'a', 6)!;
    expect(p.rooms[0].points[0]).toEqual({ x: 100, y: 100 });
    expect(p.underlay!.x).toBe(100);
  });
  it('存在しない部屋・不正な帖数は null', () => {
    expect(calibrateByTatami(base(), 'zzz', 6)).toBeNull();
    expect(calibrateByTatami(base(), 'a', 0)).toBeNull();
    expect(calibrateByTatami(base(), 'a', NaN)).toBeNull();
  });
});
