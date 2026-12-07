import { footprint, polygonArea, polygonBounds, polygonCentroid, toTatami, wallDistances } from '../geometry/geometry';
import type { Issue } from '../model/ops';
import type { Furniture, Opening, Pt, Room, RoomKind } from '../model/types';
import { fmt, isCoarsePointer, s } from '../ui/dom';
import type { State } from '../ui/state';

const FONT = "system-ui, -apple-system, 'Hiragino Sans', 'Noto Sans JP', sans-serif";
const WALL = '#3b4350';
const ACCENT = '#2563eb';
const DANGER = '#dc2626';

const ROOM_FILL: Record<RoomKind, string> = {
  room: '#fbf7ef',
  ldk: '#f8efdf',
  wet: '#e5eff5',
  entrance: '#ececec',
  closet: '#efe9df',
  hall: '#f5f2ec',
  balcony: '#e9efe8',
};

export const ROOM_KIND_LABEL: Record<RoomKind, string> = {
  room: '居室',
  ldk: 'LDK・キッチン',
  wet: '水回り',
  entrance: '玄関',
  closet: '収納',
  hall: '廊下',
  balcony: 'バルコニー',
};

export interface RenderOptions {
  /** 書き出し用（グリッド・選択表示・ハンドルを描かない） */
  forExport?: boolean;
  /** 画面のピクセルサイズ（グリッドの範囲計算用） */
  viewportW?: number;
  viewportH?: number;
}

const pts = (p: Pt[]) => p.map((q) => `${q.x},${q.y}`).join(' ');

function defs() {
  return s(
    'defs',
    {},
    s(
      'pattern',
      { id: 'gridMinor', width: 10, height: 10, patternUnits: 'userSpaceOnUse' },
      s('path', { d: 'M10 0H0V10', fill: 'none', stroke: '#e7eaee', 'stroke-width': 0.6 }),
    ),
    s(
      'pattern',
      { id: 'gridMajor', width: 100, height: 100, patternUnits: 'userSpaceOnUse' },
      s('rect', { width: 100, height: 100, fill: 'url(#gridMinor)' }),
      s('path', { d: 'M100 0H0V100', fill: 'none', stroke: '#d3d8de', 'stroke-width': 1.2 }),
    ),
    s(
      'pattern',
      { id: 'hatch', width: 12, height: 12, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
      s('rect', { width: 12, height: 12, fill: ROOM_FILL.closet }),
      s('line', { x1: 0, y1: 0, x2: 0, y2: 12, stroke: '#d8cfc0', 'stroke-width': 2 }),
    ),
  );
}

function roomEl(r: Room, selected: boolean, forExport: boolean) {
  return s('polygon', {
    points: pts(r.points),
    fill: r.kind === 'closet' ? 'url(#hatch)' : ROOM_FILL[r.kind],
    stroke: WALL,
    'stroke-width': r.kind === 'balcony' ? 3 : 8,
    'stroke-linejoin': 'miter',
    'stroke-dasharray': r.kind === 'balcony' ? '12 6' : undefined,
    'data-kind': forExport ? undefined : 'room',
    'data-id': forExport ? undefined : r.id,
    style: selected ? 'cursor: move' : undefined,
  });
}

function roomLabel(r: Room) {
  const c = polygonCentroid(r.points);
  const b = polygonBounds(r.points);
  const area = polygonArea(r.points);
  const fs = Math.max(9, Math.min(24, Math.min(b.w, b.h) / 6));
  const showSize = Math.min(b.w, b.h) > 90;
  return s(
    'g',
    { 'pointer-events': 'none', 'font-family': FONT, 'text-anchor': 'middle' },
    s('text', { x: c.x, y: showSize ? c.y - fs * 0.2 : c.y + fs * 0.35, 'font-size': fs, 'font-weight': 700, fill: '#4b5563' }, r.name),
    showSize &&
      s(
        'text',
        { x: c.x, y: c.y + fs * 1.0, 'font-size': fs * 0.7, fill: '#8a94a0' },
        `${fmt(toTatami(area))}帖 · ${fmt(area)}㎡`,
      ),
  );
}

function openingEl(o: Opening, selected: boolean, forExport: boolean) {
  const L = o.length;
  const g = s('g', {
    transform: `translate(${o.x} ${o.y}) rotate(${o.rot})`,
    'data-kind': forExport ? undefined : 'opening',
    'data-id': forExport ? undefined : o.id,
    style: forExport ? undefined : 'cursor: move',
  });
  // 壁の切り欠き
  g.append(s('rect', { x: -L / 2, y: -6, width: L, height: 12, fill: '#ffffff' }));
  if (o.kind === 'door') {
    g.append(
      s('path', {
        d: `M${-L / 2} 0 L${-L / 2} ${L} A${L} ${L} 0 0 0 ${L / 2} 0`,
        fill: 'rgba(37,99,235,0.04)',
        stroke: '#7b8794',
        'stroke-width': 1.5,
        'stroke-dasharray': '4 3',
      }),
      s('line', { x1: -L / 2, y1: 0, x2: -L / 2, y2: L, stroke: '#4b5563', 'stroke-width': 3 }),
    );
  } else {
    g.append(
      s('rect', { x: -L / 2, y: -5, width: L, height: 10, fill: '#dbeafe', stroke: '#60a5fa', 'stroke-width': 1.5 }),
      s('line', { x1: -L / 2, y1: 0, x2: L / 2, y2: 0, stroke: '#60a5fa', 'stroke-width': 1.5 }),
    );
  }
  // 掴みやすい当たり判定
  if (!forExport) g.append(s('rect', { x: -L / 2, y: -15, width: L, height: 30, fill: 'transparent' }));
  if (selected)
    g.append(
      s('rect', {
        x: -L / 2 - 3,
        y: -9,
        width: L + 6,
        height: 18,
        fill: 'none',
        stroke: ACCENT,
        'stroke-width': 2,
        'vector-effect': 'non-scaling-stroke',
      }),
    );
  return g;
}

/** 家具の向きを表す簡単な絵（家具ローカル座標、中心原点、rot=0 で手前が +y） */
function furnitureDetail(f: Furniture) {
  const { w, d } = f;
  const x0 = -w / 2;
  const y0 = -d / 2;
  const line = { fill: 'none', stroke: 'rgba(0,0,0,0.28)', 'stroke-width': 1.5 };
  switch (f.icon) {
    case 'bed': {
      const ph = Math.min(28, d * 0.15);
      return [
        s('rect', { x: x0 + 6, y: y0 + 6, width: w - 12, height: ph, rx: 5, ...line, fill: '#ffffff' }),
        s('line', { x1: x0, y1: y0 + ph + 22, x2: x0 + w, y2: y0 + ph + 22, ...line }),
      ];
    }
    case 'sofa': {
      const back = Math.min(22, d * 0.28);
      const arm = Math.min(16, w * 0.12);
      return [
        s('rect', { x: x0, y: y0, width: w, height: back, rx: 4, ...line, fill: 'rgba(0,0,0,0.08)' }),
        s('rect', { x: x0, y: y0, width: arm, height: d, rx: 4, ...line, fill: 'rgba(0,0,0,0.06)' }),
        s('rect', { x: x0 + w - arm, y: y0, width: arm, height: d, rx: 4, ...line, fill: 'rgba(0,0,0,0.06)' }),
      ];
    }
    case 'chair':
      return [s('rect', { x: x0 + 3, y: y0 + 2, width: w - 6, height: Math.min(8, d * 0.2), rx: 2, fill: 'rgba(0,0,0,0.15)' })];
    case 'desk':
    case 'table':
      return [s('rect', { x: x0 + 4, y: y0 + 4, width: w - 8, height: d - 8, rx: 3, ...line, 'stroke-dasharray': '3 3' })];
    case 'shelf': {
      const out = [];
      const n = Math.max(1, Math.floor(w / 30));
      for (let i = 1; i < n; i++) out.push(s('line', { x1: x0 + (w * i) / n, y1: y0, x2: x0 + (w * i) / n, y2: y0 + d, ...line }));
      return out;
    }
    case 'fridge':
      return [s('line', { x1: x0, y1: y0 + d - 6, x2: x0 + w, y2: y0 + d - 6, ...line, 'stroke-width': 2.5 })];
    case 'washer':
      return [s('circle', { cx: 0, cy: 3, r: Math.min(w, d) * 0.3, ...line, fill: '#ffffff' })];
    case 'tv':
      return [s('rect', { x: x0 + w * 0.15, y: y0 + 3, width: w * 0.7, height: 5, fill: '#374151' })];
    case 'plant':
      return [s('circle', { cx: 0, cy: 0, r: Math.min(w, d) * 0.4, fill: '#8cc084', stroke: '#5f9658', 'stroke-width': 1.5 })];
    default:
      return [];
  }
}

function furnitureEl(f: Furniture, selected: boolean, issue: Issue | undefined, forExport: boolean) {
  const fp = footprint(f);
  const bad = !forExport && issue && (issue.overlap || issue.outside);
  const g = s('g', {
    'data-kind': forExport ? undefined : 'furniture',
    'data-id': forExport ? undefined : f.id,
    style: forExport ? undefined : 'cursor: grab',
  });
  const body = s(
    'g',
    { transform: `translate(${f.x} ${f.y}) rotate(${f.rot})` },
    s('rect', {
      x: -f.w / 2,
      y: -f.d / 2,
      width: f.w,
      height: f.d,
      rx: 3,
      fill: f.color,
      stroke: bad ? DANGER : '#6b7280',
      'stroke-width': bad ? 3 : 1.5,
    }),
    ...furnitureDetail(f),
  );
  g.append(body);
  if (bad) g.append(s('rect', { x: fp.x, y: fp.y, width: fp.w, height: fp.h, fill: 'rgba(220,38,38,0.14)', 'pointer-events': 'none' }));

  // ラベル（回転させず常に横書き）
  let fs = Math.max(7, Math.min(15, Math.min(fp.w, fp.h) / 4.5));
  fs = Math.min(fs, (fp.w * 0.92) / Math.max(1, f.name.length));
  const showDims = fp.h > fs * 3 && fp.w > 40;
  g.append(
    s(
      'g',
      { 'pointer-events': 'none', 'font-family': FONT, 'text-anchor': 'middle' },
      s('text', { x: f.x, y: showDims ? f.y - fs * 0.15 : f.y + fs * 0.35, 'font-size': fs, 'font-weight': 600, fill: '#1f2933' }, f.name),
      showDims && s('text', { x: f.x, y: f.y + fs * 1.05, 'font-size': fs * 0.78, fill: '#4b5563' }, `${fmt(f.w)}×${fmt(f.d)}`),
    ),
  );
  if (selected)
    g.append(
      s('rect', {
        x: fp.x - 2,
        y: fp.y - 2,
        width: fp.w + 4,
        height: fp.h + 4,
        fill: 'none',
        stroke: ACCENT,
        'stroke-width': 2,
        'stroke-dasharray': '6 3',
        'vector-effect': 'non-scaling-stroke',
        'pointer-events': 'none',
      }),
    );
  return g;
}

function dimLines(f: Furniture, rooms: Pt[][], scale: number) {
  const fp = footprint(f);
  const d = wallDistances(fp, rooms);
  const g = s('g', { 'pointer-events': 'none', 'font-family': FONT });
  const fs = 12 / scale;
  const cx = fp.x + fp.w / 2;
  const cy = fp.y + fp.h / 2;
  const seg = (x1: number, y1: number, x2: number, y2: number, v: number, tx: number, ty: number) => {
    if (v < 1) return;
    g.append(
      s('line', { x1, y1, x2, y2, stroke: ACCENT, 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke', 'stroke-dasharray': '4 3' }),
      s('rect', { x: tx - fs * 1.8, y: ty - fs * 0.75, width: fs * 3.6, height: fs * 1.5, rx: fs * 0.3, fill: '#ffffff', stroke: ACCENT, 'stroke-width': 0.8, 'vector-effect': 'non-scaling-stroke' }),
      s('text', { x: tx, y: ty + fs * 0.38, 'font-size': fs, 'text-anchor': 'middle', fill: ACCENT, 'font-weight': 600 }, `${fmt(v)}`),
    );
  };
  if (d.left !== null) seg(fp.x - d.left, cy, fp.x, cy, d.left, fp.x - d.left / 2, cy);
  if (d.right !== null) seg(fp.x + fp.w, cy, fp.x + fp.w + d.right, cy, d.right, fp.x + fp.w + d.right / 2, cy);
  if (d.top !== null) seg(cx, fp.y - d.top, cx, fp.y, d.top, cx, fp.y - d.top / 2);
  if (d.bottom !== null) seg(cx, fp.y + fp.h, cx, fp.y + fp.h + d.bottom, d.bottom, cx, fp.y + fp.h + d.bottom / 2);
  return g;
}

function roomHandles(r: Room, scale: number) {
  const g = s('g', {});
  const rad = (isCoarsePointer() ? 12 : 6) / scale;
  r.points.forEach((p, i) => {
    const q = r.points[(i + 1) % r.points.length];
    const mx = (p.x + q.x) / 2;
    const my = (p.y + q.y) / 2;
    const horizontal = Math.abs(p.y - q.y) < 1e-6;
    const vertical = Math.abs(p.x - q.x) < 1e-6;
    g.append(
      s('rect', {
        x: mx - rad,
        y: my - rad,
        width: rad * 2,
        height: rad * 2,
        fill: '#ffffff',
        stroke: ACCENT,
        'stroke-width': 2,
        'vector-effect': 'non-scaling-stroke',
        'data-handle': 'edge',
        'data-i': i,
        style: `cursor: ${horizontal ? 'ns-resize' : vertical ? 'ew-resize' : 'move'}`,
      }),
    );
  });
  r.points.forEach((p, i) =>
    g.append(
      s('circle', {
        cx: p.x,
        cy: p.y,
        r: rad,
        fill: ACCENT,
        stroke: '#ffffff',
        'stroke-width': 2,
        'vector-effect': 'non-scaling-stroke',
        'data-handle': 'vertex',
        'data-i': i,
        style: 'cursor: crosshair',
      }),
    ),
  );
  return g;
}

function segmentLabel(a: Pt, b: Pt, scale: number) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const fs = 12 / scale;
  return s(
    'text',
    {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2 - fs * 0.6,
      'font-size': fs,
      'text-anchor': 'middle',
      fill: ACCENT,
      'font-weight': 700,
      'font-family': FONT,
      stroke: '#ffffff',
      'stroke-width': 3 / scale,
      'paint-order': 'stroke',
    },
    `${fmt(len)}cm`,
  );
}

function modeOverlay(st: State) {
  const g = s('g', { 'pointer-events': 'none' });
  const m = st.mode;
  if (m.type === 'select') return g;
  const sc = st.view.scale;
  const all = m.cursor ? [...m.points, m.cursor] : m.points;
  if (m.type === 'draw' && m.points.length >= 3)
    g.append(s('polygon', { points: pts(all), fill: 'rgba(37,99,235,0.08)', stroke: 'none' }));
  if (all.length >= 2)
    g.append(
      s('polyline', {
        points: pts(all),
        fill: 'none',
        stroke: m.type === 'draw' ? ACCENT : '#ea580c',
        'stroke-width': 2,
        'vector-effect': 'non-scaling-stroke',
      }),
    );
  for (const p of m.points)
    g.append(s('circle', { cx: p.x, cy: p.y, r: 5 / sc, fill: m.type === 'draw' ? ACCENT : '#ea580c' }));
  if (m.type === 'draw' && m.points.length >= 3)
    g.append(
      s('circle', { cx: m.points[0].x, cy: m.points[0].y, r: 12 / sc, fill: 'none', stroke: ACCENT, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }),
    );
  if (m.cursor && m.points.length > 0 && m.type === 'draw') g.append(segmentLabel(m.points[m.points.length - 1], m.cursor, sc));
  if (m.cursor) {
    // 照準（指で操作するときに打つ位置が見えるように）
    const c = m.cursor;
    const L = 18 / sc;
    const col = m.type === 'draw' ? ACCENT : '#ea580c';
    g.append(
      s('line', { x1: c.x - L, y1: c.y, x2: c.x + L, y2: c.y, stroke: col, 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }),
      s('line', { x1: c.x, y1: c.y - L, x2: c.x, y2: c.y + L, stroke: col, 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }),
      s('circle', { cx: c.x, cy: c.y, r: 6 / sc, fill: 'none', stroke: col, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }),
    );
  }
  return g;
}

/** SVG の中身を状態から作り直す */
export function renderPlan(svg: SVGSVGElement, st: State, issues: Map<string, Issue>, opt: RenderOptions = {}) {
  const { plan, sel, view } = st;
  const ex = !!opt.forExport;
  const frag: Node[] = [defs()];

  if (!ex) {
    const vw = (opt.viewportW ?? 1000) / view.scale;
    const vh = (opt.viewportH ?? 800) / view.scale;
    frag.push(s('rect', { x: view.x - 100, y: view.y - 100, width: vw + 200, height: vh + 200, fill: 'url(#gridMajor)', 'data-kind': 'bg' }));
  } else {
    frag.push(s('rect', { x: -1e5, y: -1e5, width: 2e5, height: 2e5, fill: '#ffffff' }));
  }

  const u = plan.underlay;
  if (u && u.visible)
    frag.push(
      s('image', {
        href: u.src,
        x: u.x,
        y: u.y,
        width: u.pxW * u.cmPerPx,
        height: u.pxH * u.cmPerPx,
        opacity: u.opacity,
        preserveAspectRatio: 'none',
        'pointer-events': 'none',
      }),
    );

  // 下絵をなぞるときに透けて見えるよう、下絵がある間は部屋を半透明に
  const roomLayer = s('g', { opacity: u && u.visible && !ex ? 0.72 : 1 });
  for (const r of plan.rooms) roomLayer.append(roomEl(r, !ex && sel?.type === 'room' && sel.id === r.id, ex));
  frag.push(roomLayer);

  const labelLayer = s('g', {});
  for (const r of plan.rooms) labelLayer.append(roomLabel(r));
  frag.push(labelLayer);

  for (const o of plan.openings) frag.push(openingEl(o, !ex && sel?.type === 'opening' && sel.id === o.id, ex));
  for (const f of plan.furniture) frag.push(furnitureEl(f, !ex && sel?.type === 'furniture' && sel.id === f.id, issues.get(f.id), ex));

  if (!ex && sel) {
    if (sel.type === 'furniture' && st.showDims) {
      const f = plan.furniture.find((x) => x.id === sel.id);
      if (f) frag.push(dimLines(f, plan.rooms.filter((r) => r.kind !== 'balcony').map((r) => r.points), view.scale));
    }
    if (sel.type === 'room') {
      const r = plan.rooms.find((x) => x.id === sel.id);
      if (r) {
        frag.push(
          s('polygon', { points: pts(r.points), fill: 'rgba(37,99,235,0.06)', stroke: ACCENT, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }),
        );
        r.points.forEach((p, i) => frag.push(segmentLabel(p, r.points[(i + 1) % r.points.length], view.scale)));
        frag.push(roomHandles(r, view.scale));
      }
    }
  }
  if (!ex) frag.push(modeOverlay(st));

  svg.replaceChildren(...frag);
}
