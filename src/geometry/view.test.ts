import { describe, expect, it } from 'vitest';
import { pinchView, clampScale, MIN_SCALE, MAX_SCALE } from './view';

describe('clampScale', () => {
  it('範囲内に収める', () => {
    expect(clampScale(100)).toBe(MAX_SCALE);
    expect(clampScale(0)).toBe(MIN_SCALE);
    expect(clampScale(1)).toBe(1);
  });
});

describe('pinchView', () => {
  const start = { x: 0, y: 0, scale: 1 };
  it('指の間隔が2倍なら2倍に拡大し、中点の下の世界座標を保つ', () => {
    const v = pinchView(start, { x: 90, y: 100 }, { x: 110, y: 100 }, { x: 80, y: 100 }, { x: 120, y: 100 });
    expect(v.scale).toBe(2);
    // 中点 (100,100) の下の世界座標は開始時 (100,100) → 拡大後も同じ
    expect(v.x + 100 / v.scale).toBeCloseTo(100);
    expect(v.y + 100 / v.scale).toBeCloseTo(100);
  });
  it('間隔そのままで中点が動けば平行移動だけ', () => {
    const v = pinchView(start, { x: 90, y: 100 }, { x: 110, y: 100 }, { x: 140, y: 150 }, { x: 160, y: 150 });
    expect(v).toEqual({ scale: 1, x: -50, y: -50 });
  });
  it('開始時の指が同じ位置なら倍率を変えない', () => {
    const v = pinchView(start, { x: 10, y: 10 }, { x: 10, y: 10 }, { x: 50, y: 10 }, { x: 10, y: 10 });
    expect(v.scale).toBe(1);
  });
});
