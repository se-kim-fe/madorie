import { describe, expect, it } from 'vitest';
import { magnetRect, magnetToWall } from './magnet';
import { rectPolygon } from './geometry';

const rooms = [rectPolygon({ x: 0, y: 0, w: 300, h: 300 })];

describe('magnetRect', () => {
  it('壁の近くなら壁に吸着する', () => {
    expect(magnetRect({ x: 4, y: 100, w: 50, h: 50 }, rooms, 8)).toEqual({ dx: -4, dy: 0 });
  });
  it('右下の壁にも吸着する', () => {
    expect(magnetRect({ x: 245, y: 255, w: 50, h: 40 }, rooms, 8)).toEqual({ dx: 5, dy: 5 });
  });
  it('遠ければ動かさない', () => {
    expect(magnetRect({ x: 100, y: 100, w: 50, h: 50 }, rooms, 8)).toEqual({ dx: 0, dy: 0 });
  });
  it('辺の範囲外の壁線には吸着しない', () => {
    expect(magnetRect({ x: 400, y: 2, w: 50, h: 50 }, rooms, 8)).toEqual({ dx: 0, dy: 0 });
  });
});

describe('magnetToWall', () => {
  it('水平な壁に乗せる', () => {
    expect(magnetToWall({ x: 100, y: 12 }, rooms, 20)).toEqual({ x: 100, y: 0 });
  });
  it('垂直な壁に乗せる', () => {
    expect(magnetToWall({ x: 291, y: 100 }, rooms, 20)).toEqual({ x: 300, y: 100 });
  });
  it('遠ければそのまま', () => {
    expect(magnetToWall({ x: 150, y: 150 }, rooms, 20)).toEqual({ x: 150, y: 150 });
  });
});
