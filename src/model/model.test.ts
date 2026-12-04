import { describe, expect, it } from 'vitest';
import { History } from './history';
import { rotateFurniture, duplicateFurniture, findIssues } from './ops';
import type { Furniture, Plan } from './types';
import { rectPolygon } from '../geometry/geometry';

const f = (over: Partial<Furniture> = {}): Furniture => ({
  id: 'a', icon: 'bed', name: 'ベッド', w: 100, d: 200, x: 100, y: 150, rot: 0, color: '#ccc', ...over,
});

describe('History', () => {
  it('push → undo → redo', () => {
    const h = new History<number>(1);
    h.push(2);
    h.push(3);
    expect(h.current).toBe(3);
    expect(h.undo()).toBe(2);
    expect(h.undo()).toBe(1);
    expect(h.undo()).toBe(1);
    expect(h.redo()).toBe(2);
  });
  it('undo 後の push で redo 履歴は消える', () => {
    const h = new History<number>(1);
    h.push(2);
    h.undo();
    h.push(5);
    expect(h.canRedo).toBe(false);
    expect(h.current).toBe(5);
  });
  it('上限を超えると古いものから捨てる', () => {
    const h = new History<number>(0, 3);
    for (let i = 1; i <= 5; i++) h.push(i);
    h.undo(); h.undo(); h.undo(); h.undo();
    expect(h.current).toBe(3);
  });
  it('保持する値は複製され、外からの変更の影響を受けない', () => {
    const obj = { a: 1 };
    const h = new History(obj);
    obj.a = 99;
    expect(h.current.a).toBe(1);
  });
});

describe('ops', () => {
  it('rotateFurniture は 90° ずつ回る', () => {
    expect(rotateFurniture(f({ rot: 270 })).rot).toBe(0);
    expect(rotateFurniture(f({ rot: 0 })).rot).toBe(90);
  });
  it('duplicateFurniture は新IDで少しずらす', () => {
    const d = duplicateFurniture(f());
    expect(d.id).not.toBe('a');
    expect(d.x).toBe(120);
    expect(d.y).toBe(170);
  });
  it('findIssues は重なりとはみ出しを返す', () => {
    const plan: Plan = {
      rooms: [{ id: 'r', name: '洋室', kind: 'room', points: rectPolygon({ x: 0, y: 0, w: 300, h: 300 }) }],
      openings: [],
      furniture: [
        f({ id: 'a', x: 100, y: 150 }),
        f({ id: 'b', x: 150, y: 150 }),
        f({ id: 'c', x: 280, y: 150 }),
      ],
    };
    const issues = findIssues(plan);
    expect(issues.get('a')).toEqual({ overlap: true, outside: false });
    expect(issues.get('b')).toEqual({ overlap: true, outside: false });
    expect(issues.get('c')).toEqual({ overlap: false, outside: true });
  });
  it('バルコニーは床として扱わない', () => {
    const plan: Plan = {
      rooms: [{ id: 'r', name: 'バルコニー', kind: 'balcony', points: rectPolygon({ x: 0, y: 0, w: 300, h: 300 }) }],
      openings: [],
      furniture: [f()],
    };
    expect(findIssues(plan).get('a')?.outside).toBe(true);
  });
});

describe('clonePlan', () => {
  it('下絵以外は深いコピー', async () => {
    const { clonePlan } = await import('./clone');
    const p: Plan = { rooms: [], openings: [], furniture: [f()], underlay: { src: 'data:image/png;base64,AA', pxW: 1, pxH: 1, x: 0, y: 0, cmPerPx: 1, opacity: 1, visible: true } };
    const c = clonePlan(p);
    expect(c).toEqual(p);
    expect(c.furniture[0]).not.toBe(p.furniture[0]);
    expect(c.underlay).not.toBe(p.underlay);
    c.underlay!.opacity = 0.2;
    expect(p.underlay!.opacity).toBe(1);
  });
  it('History に渡せばスナップショットが独立する', async () => {
    const { clonePlan } = await import('./clone');
    const p: Plan = { rooms: [], openings: [], furniture: [f()] };
    const h = new History(p, 10, clonePlan);
    p.furniture[0].x = 999;
    expect(h.current.furniture[0].x).toBe(100);
  });
});
