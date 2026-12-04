import { describe, expect, it } from 'vitest';
import { generateLayout, LAYOUT_TYPES } from './templates';
import { polygonArea, polygonBounds, rectsOverlap } from '../geometry/geometry';

describe('generateLayout', () => {
  it.each(LAYOUT_TYPES)('%s: 総面積が指定値に近い（±2%%）', (type) => {
    const rooms = generateLayout(type, 45);
    const total = rooms.reduce((s, r) => s + polygonArea(r.points), 0);
    expect(Math.abs(total - 45) / 45).toBeLessThan(0.02);
  });

  it.each(LAYOUT_TYPES)('%s: 部屋同士が重ならない', (type) => {
    const rooms = generateLayout(type, 60);
    for (let i = 0; i < rooms.length; i++)
      for (let j = i + 1; j < rooms.length; j++)
        expect(rectsOverlap(polygonBounds(rooms[i].points), polygonBounds(rooms[j].points))).toBe(false);
  });

  it('座標は 5cm 単位', () => {
    for (const r of generateLayout('2LDK', 47.3))
      for (const p of r.points) {
        expect(p.x % 5).toBe(0);
        expect(p.y % 5).toBe(0);
      }
  });

  it('2LDK は洋室2つと LDK を含む', () => {
    const names = generateLayout('2LDK', 50).map((r) => r.name);
    expect(names.filter((n) => n.startsWith('洋室')).length).toBe(2);
    expect(names).toContain('LDK');
  });

  it('ID が一意', () => {
    const ids = generateLayout('3LDK', 70).map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('面積が 0 以下は例外', () => {
    expect(() => generateLayout('1R', 0)).toThrow();
  });
});
