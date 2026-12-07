import { describe, expect, it } from 'vitest';
import {
  footprint,
  rectsOverlap,
  polygonArea,
  toTatami,
  pointInPolygon,
  isInsideFloor,
  wallDistances,
  snap,
  cmPerPxFromTwoPoints,
  rectPolygon,
  polygonBounds,
  moveEdge,
} from './geometry';
import type { Furniture } from '../model/types';

const furn = (over: Partial<Furniture> = {}): Furniture => ({
  id: 'f',
  icon: 'plain',
  name: 'x',
  w: 200,
  d: 100,
  x: 100,
  y: 50,
  rot: 0,
  color: '#000',
  ...over,
});

describe('footprint', () => {
  it('rot=0 は幅×奥行の中心矩形', () => {
    expect(footprint(furn())).toEqual({ x: 0, y: 0, w: 200, h: 100 });
  });
  it('rot=90 は幅と奥行が入れ替わる', () => {
    expect(footprint(furn({ rot: 90 }))).toEqual({ x: 50, y: -50, w: 100, h: 200 });
  });
  it('rot=180 は入れ替わらない', () => {
    expect(footprint(furn({ rot: 180 }))).toEqual({ x: 0, y: 0, w: 200, h: 100 });
  });
});

describe('rectsOverlap', () => {
  it('重なれば true', () => {
    expect(rectsOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 })).toBe(true);
  });
  it('辺が接するだけなら false', () => {
    expect(rectsOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 })).toBe(false);
  });
  it('離れていれば false', () => {
    expect(rectsOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 20, w: 10, h: 10 })).toBe(false);
  });
});

describe('polygonArea / toTatami', () => {
  it('矩形の面積（㎡）', () => {
    expect(polygonArea(rectPolygon({ x: 0, y: 0, w: 300, h: 400 }))).toBeCloseTo(12);
  });
  it('L字の面積', () => {
    const l = [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 100 },
      { x: 100, y: 100 },
      { x: 100, y: 200 },
      { x: 0, y: 200 },
    ];
    expect(polygonArea(l)).toBeCloseTo(3);
  });
  it('点の向きに依存しない', () => {
    expect(polygonArea(rectPolygon({ x: 0, y: 0, w: 100, h: 100 }).reverse())).toBeCloseTo(1);
  });
  it('1帖 = 1.62㎡', () => {
    expect(toTatami(9.72)).toBeCloseTo(6);
  });
});

describe('pointInPolygon', () => {
  const sq = rectPolygon({ x: 0, y: 0, w: 100, h: 100 });
  it('内側', () => expect(pointInPolygon({ x: 50, y: 50 }, sq)).toBe(true));
  it('外側', () => expect(pointInPolygon({ x: 150, y: 50 }, sq)).toBe(false));
  it('辺上は内側扱い', () => expect(pointInPolygon({ x: 100, y: 50 }, sq)).toBe(true));
});

describe('isInsideFloor', () => {
  const rooms = [
    rectPolygon({ x: 0, y: 0, w: 300, h: 300 }),
    rectPolygon({ x: 300, y: 0, w: 300, h: 300 }),
  ];
  it('部屋内に収まれば true', () => {
    expect(isInsideFloor({ x: 10, y: 10, w: 100, h: 100 }, rooms)).toBe(true);
  });
  it('隣の部屋の部屋に収まれば true', () => {
    expect(isInsideFloor({ x: 310, y: 10, w: 100, h: 100 }, rooms)).toBe(true);
  });
  it('壁をまたいで2部屋にかかれば false', () => {
    expect(isInsideFloor({ x: 250, y: 10, w: 100, h: 100 }, rooms)).toBe(false);
  });
  it('はみ出せば false', () => {
    expect(isInsideFloor({ x: 250, y: 250, w: 100, h: 100 }, rooms)).toBe(false);
  });
  it('L字の欠けにかかれば false', () => {
    const l = [
      [
        { x: 0, y: 0 },
        { x: 200, y: 0 },
        { x: 200, y: 100 },
        { x: 100, y: 100 },
        { x: 100, y: 200 },
        { x: 0, y: 200 },
      ],
    ];
    expect(isInsideFloor({ x: 50, y: 50, w: 100, h: 100 }, l)).toBe(false);
  });
});

describe('wallDistances', () => {
  it('四方の壁までの距離', () => {
    const rooms = [rectPolygon({ x: 0, y: 0, w: 400, h: 300 })];
    expect(wallDistances({ x: 50, y: 20, w: 100, h: 100 }, rooms)).toEqual({
      left: 50,
      right: 250,
      top: 20,
      bottom: 180,
    });
  });
  it('壁が無い方向は null', () => {
    expect(wallDistances({ x: 0, y: 0, w: 10, h: 10 }, [])).toEqual({
      left: null,
      right: null,
      top: null,
      bottom: null,
    });
  });
});

describe('snap', () => {
  it('グリッドに丸める', () => {
    expect(snap(123, 10)).toBe(120);
    expect(snap(126, 5)).toBe(125);
  });
  it('grid=0 ならそのまま', () => expect(snap(123.4, 0)).toBe(123.4));
});

describe('cmPerPxFromTwoPoints', () => {
  it('2点間ピクセル距離と実寸から縮尺', () => {
    expect(cmPerPxFromTwoPoints({ x: 0, y: 0 }, { x: 30, y: 40 }, 100)).toBeCloseTo(2);
  });
  it('同一点は null', () => {
    expect(cmPerPxFromTwoPoints({ x: 1, y: 1 }, { x: 1, y: 1 }, 100)).toBeNull();
  });
  it('実寸が0以下は null', () => {
    expect(cmPerPxFromTwoPoints({ x: 0, y: 0 }, { x: 1, y: 1 }, 0)).toBeNull();
  });
});

describe('polygonBounds', () => {
  it('外接矩形', () => {
    expect(polygonBounds([{ x: 10, y: 5 }, { x: 50, y: 30 }, { x: 0, y: 20 }])).toEqual({
      x: 0,
      y: 5,
      w: 50,
      h: 25,
    });
  });
});

describe('moveEdge', () => {
  it('垂直な辺を左右に動かす', () => {
    const r = rectPolygon({ x: 0, y: 0, w: 100, h: 100 });
    // 辺1 = (100,0)->(100,100)
    const moved = moveEdge(r, 1, { x: 130, y: 999 });
    expect(polygonBounds(moved)).toEqual({ x: 0, y: 0, w: 130, h: 100 });
  });
  it('水平な辺を上下に動かす', () => {
    const r = rectPolygon({ x: 0, y: 0, w: 100, h: 100 });
    // 辺2 = (100,100)->(0,100)
    const moved = moveEdge(r, 2, { x: -50, y: 160 });
    expect(polygonBounds(moved)).toEqual({ x: 0, y: 0, w: 100, h: 160 });
  });
});

describe('rotatePolygon90', () => {
  it('外接矩形の中心を軸に時計回り90°回す', async () => {
    const { rotatePolygon90 } = await import('./geometry');
    const r = rotatePolygon90(rectPolygon({ x: 0, y: 0, w: 400, h: 200 }));
    expect(polygonBounds(r)).toEqual({ x: 100, y: -100, w: 200, h: 400 });
  });
  it('L字も面積を保つ', async () => {
    const { rotatePolygon90 } = await import('./geometry');
    const l = [
      { x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 100 },
      { x: 100, y: 100 }, { x: 100, y: 200 }, { x: 0, y: 200 },
    ];
    expect(polygonArea(rotatePolygon90(l))).toBeCloseTo(3);
  });
  it('4回で元に戻る', async () => {
    const { rotatePolygon90 } = await import('./geometry');
    const p = rectPolygon({ x: 10, y: 20, w: 330, h: 255 });
    const r = rotatePolygon90(rotatePolygon90(rotatePolygon90(rotatePolygon90(p))));
    expect(polygonBounds(r)).toEqual(polygonBounds(p));
  });
});
