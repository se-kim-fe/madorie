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

describe('zoomLimits', () => {
  it('全体表示の倍率を基準に、縮小は半分まで・拡大は6倍まで', async () => {
    const { zoomLimits } = await import('./view');
    expect(zoomLimits(0.4)).toEqual({ min: 0.2, max: 2.4000000000000004 });
  });
  it('絶対的な上限・下限を超えない', async () => {
    const { zoomLimits } = await import('./view');
    expect(zoomLimits(5).max).toBe(MAX_SCALE);
    expect(zoomLimits(0.01).min).toBe(MIN_SCALE);
  });
  it('clampScale は範囲を指定できる', () => {
    expect(clampScale(10, { min: 0.2, max: 2 })).toBe(2);
    expect(clampScale(0.1, { min: 0.2, max: 2 })).toBe(0.2);
  });
  it('pinchView も範囲を守る', () => {
    const v = pinchView({ x: 0, y: 0, scale: 1 }, { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 }, { min: 0.5, max: 2 });
    expect(v.scale).toBe(2);
  });
});
