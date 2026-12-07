import { footprint, moveEdge, snap } from '../geometry/geometry';
import { magnetRect, magnetToWall } from '../geometry/magnet';
import type { Pt } from '../model/types';
import { pinchView } from '../geometry/view';
import type { App } from './app';
import { isCoarsePointer } from './dom';

type Drag =
  | {
      kind: 'pan';
      startClient: Pt;
      startView: Pt;
      pendingSelect: { type: 'room'; id: string } | null;
      /** 描画・縮尺合わせ中のタップ位置（動かさずに離したら点を打つ） */
      tap: { world: Pt; shift: boolean } | null;
      /** 指での操作。指 1 本では画面を動かさない（2 本指で動かす） */
      touch: boolean;
      /** 指で点を打つとき、指に隠れないよう少し上に照準を出す */
      aim: boolean;
      moved: boolean;
    }
  | { kind: 'furniture'; id: string; offset: Pt; moved: boolean }
  | { kind: 'opening'; id: string; offset: Pt; moved: boolean }
  | { kind: 'room'; id: string; start: Pt; orig: Pt[]; moved: boolean }
  | { kind: 'vertex'; id: string; i: number; moved: boolean }
  | { kind: 'edge'; id: string; i: number; orig: Pt[]; moved: boolean };

const closePx = () => (isCoarsePointer() ? 24 : 12);
/** 指で点を打つときの照準のずれ（画面 px、指の上に出す） */
const AIM_OFFSET = 70;
/** これ以上動いたらタップではなくドラッグとみなす（画面 px） */
const tapSlop = () => (isCoarsePointer() ? 8 : 3);

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLElement && t.isContentEditable);

/** 描画中の点。グリッドに合わせ、ほぼ水平・垂直なら（または Shift で）軸にそろえる */
function drawPoint(app: App, raw: Pt, prev: Pt | undefined, shift: boolean): Pt {
  const g = app.st.snap;
  let p = { x: snap(raw.x, g), y: snap(raw.y, g) };
  if (prev) {
    const dx = Math.abs(p.x - prev.x);
    const dy = Math.abs(p.y - prev.y);
    const nearAxis = Math.min(dx, dy) <= Math.max(dx, dy) * Math.tan((6 * Math.PI) / 180);
    if (shift || nearAxis) p = dx >= dy ? { x: p.x, y: prev.y } : { x: prev.x, y: p.y };
  }
  return p;
}

export function bindInteraction(app: App, onCalibrate: (a: Pt, b: Pt) => void) {
  const svg = app.svg;
  let drag: Drag | null = null;

  const target = (e: Event) => {
    const el = (e.target as Element).closest('[data-kind],[data-handle]');
    if (!el) return null;
    return {
      kind: el.getAttribute('data-kind'),
      id: el.getAttribute('data-id'),
      handle: el.getAttribute('data-handle'),
      i: Number(el.getAttribute('data-i')),
    };
  };

  /** 画面上で押されている指（またはマウス） */
  const pointers = new Map<number, Pt>();
  let pinch: { view: { x: number; y: number; scale: number }; a: Pt; b: Pt; ids: [number, number] } | null = null;
  const local = (p: Pt): Pt => {
    const r = svg.getBoundingClientRect();
    return { x: p.x - r.left, y: p.y - r.top };
  };

  /** 計算済みの点を描画中の図形に足す（最初の点の近くなら閉じる） */
  const pushDrawPoint = (q: Pt) => {
    const mode = app.st.mode;
    if (mode.type !== 'draw') return;
    const pts = mode.points;
    if (pts.length >= 3 && Math.hypot(pts[0].x - q.x, pts[0].y - q.y) * app.st.view.scale <= closePx()) {
      app.finishDrawing();
      return;
    }
    pts.push(q);
    app.render();
  };

  /** 描画・縮尺合わせのタップ（ドラッグしなかったクリック）を処理する */
  const handleTap = (p: Pt, shift: boolean) => {
    const mode = app.st.mode;
    if (mode.type === 'draw') {
      const pts = mode.points;
      if (pts.length >= 3) {
        const first = pts[0];
        if (Math.hypot(first.x - p.x, first.y - p.y) * app.st.view.scale <= closePx()) {
          app.finishDrawing();
          return;
        }
      }
      pts.push(drawPoint(app, p, pts[pts.length - 1], shift));
      mode.cursor = null;
      app.render();
    } else if (mode.type === 'calibrate') {
      mode.points.push(p);
      app.render();
      if (mode.points.length === 2) onCalibrate(mode.points[0], mode.points[1]);
    }
  };

  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 1) return;
    svg.focus({ preventScroll: true });
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      // 既に離された指などは捕捉できない。捕捉なしでも操作は続けられる
    }

    // 2 本目の指: それまでの操作をやめてピンチに切り替える
    if (pointers.size === 2) {
      if (drag && drag.kind !== 'pan' && drag.moved) app.commit();
      drag = null;
      svg.classList.remove('panning');
      // 描画中に出していた照準は消す（ピンチ後に点が打たれないように）
      const m = app.st.mode;
      if (m.type !== 'select') m.cursor = null;
      const [[ia, pa], [ib, pb]] = [...pointers.entries()];
      pinch = { view: { ...app.st.view }, a: local(pa), b: local(pb), ids: [ia, ib] };
      return;
    }
    if (pointers.size > 2 || pinch) return;

    const p = app.toWorld(e.clientX, e.clientY);
    const mode = app.st.mode;

    const touch = e.pointerType === 'touch' || e.pointerType === 'pen';

    // 描画・縮尺合わせ中
    //  マウス: ドラッグなら画面移動、クリックなら点を打つ
    //  指: 押している間は指の少し上に照準を出し、離した位置に点を打つ
    if (mode.type !== 'select') {
      if (touch) {
        const aim = app.toWorld(e.clientX, e.clientY - AIM_OFFSET);
        mode.cursor = mode.type === 'draw' ? drawPoint(app, aim, mode.points[mode.points.length - 1], false) : aim;
        app.render();
      }
      drag = {
        kind: 'pan',
        startClient: { x: e.clientX, y: e.clientY },
        startView: { x: app.st.view.x, y: app.st.view.y },
        pendingSelect: null,
        tap: e.button === 0 ? { world: p, shift: e.shiftKey } : null,
        touch,
        aim: touch,
        moved: false,
      };
      return;
    }

    const t = e.button === 1 ? null : target(e);
    const selId = app.st.sel?.id;

    if (t?.handle && app.st.sel?.type === 'room') {
      const room = app.plan.rooms.find((r) => r.id === selId);
      if (room) {
        drag =
          t.handle === 'vertex'
            ? { kind: 'vertex', id: room.id, i: t.i, moved: false }
            : { kind: 'edge', id: room.id, i: t.i, orig: room.points.map((q) => ({ ...q })), moved: false };
        return;
      }
    }
    if (t?.kind === 'furniture' && t.id) {
      const f = app.plan.furniture.find((x) => x.id === t.id)!;
      drag = { kind: 'furniture', id: t.id, offset: { x: p.x - f.x, y: p.y - f.y }, moved: false };
      app.select({ type: 'furniture', id: t.id });
      return;
    }
    if (t?.kind === 'opening' && t.id) {
      const o = app.plan.openings.find((x) => x.id === t.id)!;
      drag = { kind: 'opening', id: t.id, offset: { x: p.x - o.x, y: p.y - o.y }, moved: false };
      app.select({ type: 'opening', id: t.id });
      return;
    }
    if (t?.kind === 'room' && t.id && selId === t.id) {
      const room = app.plan.rooms.find((r) => r.id === t.id)!;
      drag = { kind: 'room', id: t.id, start: p, orig: room.points.map((q) => ({ ...q })), moved: false };
      return;
    }
    drag = {
      kind: 'pan',
      startClient: { x: e.clientX, y: e.clientY },
      startView: { x: app.st.view.x, y: app.st.view.y },
      pendingSelect: t?.kind === 'room' && t.id ? { type: 'room', id: t.id } : null,
      tap: null,
      touch,
      aim: false,
      moved: false,
    };
  });

  svg.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch) {
      const a = pointers.get(pinch.ids[0]);
      const b = pointers.get(pinch.ids[1]);
      if (a && b) {
        app.st.view = pinchView(pinch.view, pinch.a, pinch.b, local(a), local(b), app.zoomLimits());
        app.render();
      }
      return;
    }
    const mode = app.st.mode;
    if (!drag && mode.type !== 'select' && e.pointerType === 'mouse') {
      const raw = app.toWorld(e.clientX, e.clientY);
      mode.cursor = mode.type === 'draw' ? drawPoint(app, raw, mode.points[mode.points.length - 1], e.shiftKey) : raw;
      app.render();
      return;
    }
    if (!drag) return;
    const p = app.toWorld(e.clientX, e.clientY);
    const g = app.st.snap;
    const plan = app.plan;
    const sc = app.st.view.scale;

    switch (drag.kind) {
      case 'pan': {
        if (drag.aim && mode.type !== 'select') {
          // 照準を指に合わせて動かす（画面は動かさない）
          const aim = app.toWorld(e.clientX, e.clientY - AIM_OFFSET);
          mode.cursor = mode.type === 'draw' ? drawPoint(app, aim, mode.points[mode.points.length - 1], false) : aim;
          break;
        }
        const dx = e.clientX - drag.startClient.x;
        const dy = e.clientY - drag.startClient.y;
        if (!drag.moved && Math.hypot(dx, dy) < tapSlop()) return;
        drag.moved = true;
        // 指 1 本では画面を動かさない（勝手に動いて不快なため。移動は 2 本指で）
        if (drag.touch) return;
        svg.classList.add('panning');
        app.st.view.x = drag.startView.x - dx / sc;
        app.st.view.y = drag.startView.y - dy / sc;
        break;
      }
      case 'furniture': {
        const f = plan.furniture.find((x) => x.id === (drag as { id: string }).id);
        if (!f) return;
        const raw = { ...f, x: p.x - drag.offset.x, y: p.y - drag.offset.y };
        const fp = footprint(raw);
        let x = snap(fp.x, g) + fp.w / 2;
        let y = snap(fp.y, g) + fp.h / 2;
        if (app.st.magnet) {
          const m = magnetRect({ ...fp, x: x - fp.w / 2, y: y - fp.h / 2 }, plan.rooms.filter((r) => r.kind !== 'balcony').map((r) => r.points), Math.max(4, 10 / sc));
          x += m.dx;
          y += m.dy;
        }
        if (x !== f.x || y !== f.y) {
          f.x = x;
          f.y = y;
          drag.moved = true;
        }
        break;
      }
      case 'opening': {
        const o = plan.openings.find((x) => x.id === (drag as { id: string }).id);
        if (!o) return;
        let q = { x: snap(p.x - drag.offset.x, g), y: snap(p.y - drag.offset.y, g) };
        if (app.st.magnet) q = magnetToWall(q, plan.rooms.map((r) => r.points), Math.max(10, 16 / sc));
        if (q.x !== o.x || q.y !== o.y) {
          o.x = q.x;
          o.y = q.y;
          drag.moved = true;
        }
        break;
      }
      case 'room': {
        const r = plan.rooms.find((x) => x.id === (drag as { id: string }).id);
        if (!r) return;
        const dx = snap(p.x - drag.start.x, g);
        const dy = snap(p.y - drag.start.y, g);
        r.points = drag.orig.map((q) => ({ x: q.x + dx, y: q.y + dy }));
        drag.moved = drag.moved || dx !== 0 || dy !== 0;
        break;
      }
      case 'vertex': {
        const r = plan.rooms.find((x) => x.id === (drag as { id: string }).id);
        if (!r) return;
        r.points[drag.i] = { x: snap(p.x, g), y: snap(p.y, g) };
        drag.moved = true;
        break;
      }
      case 'edge': {
        const r = plan.rooms.find((x) => x.id === (drag as { id: string }).id);
        if (!r) return;
        r.points = moveEdge(drag.orig, drag.i, { x: snap(p.x, g), y: snap(p.y, g) });
        drag.moved = true;
        break;
      }
    }
    app.render();
  });

  const end = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
    if (pinch) {
      // 指が全部離れるまで、残った指では何もしない
      if (pointers.size === 0) pinch = null;
      return;
    }
    if (!drag) return;
    const d = drag;
    drag = null;
    svg.classList.remove('panning');
    if (d.kind === 'pan') {
      if (e.type === 'pointercancel') return;
      if (d.aim) {
        // 指を離した時点の照準に点を打つ
        const m = app.st.mode;
        if (m.type !== 'select' && m.cursor) {
          const at = m.cursor;
          m.cursor = null;
          if (m.type === 'draw') pushDrawPoint(at);
          else handleTap(at, false);
        }
        return;
      }
      if (d.moved) return;
      if (d.tap) handleTap(d.tap.world, d.tap.shift);
      else app.select(d.pendingSelect);
      return;
    }
    if (d.moved) app.commit();
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);

  svg.addEventListener('dblclick', () => {
    if (app.st.mode.type === 'draw') app.finishDrawing();
  });

  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const k = e.deltaMode === 1 ? 0.05 : 0.0015;
      app.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * k));
    },
    { passive: false },
  );

  svg.addEventListener('pointerleave', () => {
    const m = app.st.mode;
    if (m.type !== 'select' && m.cursor) {
      m.cursor = null;
      app.render();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (isTyping(e.target) || document.querySelector('dialog[open]')) return;
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key;
    if (mod && k.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) app.redo();
      else app.undo();
      return;
    }
    if (mod && k.toLowerCase() === 'y') {
      e.preventDefault();
      app.redo();
      return;
    }
    if (mod && k.toLowerCase() === 'd') {
      e.preventDefault();
      app.duplicateSelected();
      return;
    }
    if (mod) return;
    const mode = app.st.mode;
    if (k === 'Escape') {
      // 寸法の無い図面: 縮尺合わせを飛ばして、すぐ部屋をなぞれるようにする
      if (mode.type === 'calibrate' && app.plan.underlay && app.plan.rooms.length === 0)
        app.setMode({ type: 'draw', points: [], cursor: null });
      else if (mode.type !== 'select') app.setMode({ type: 'select' });
      else app.select(null);
      return;
    }
    if (k === 'Enter' && mode.type === 'draw') {
      app.finishDrawing();
      return;
    }
    if (k === 'Backspace' && mode.type === 'draw') {
      e.preventDefault();
      mode.points.pop();
      app.render();
      return;
    }
    if (k === 'Delete' || k === 'Backspace') {
      e.preventDefault();
      app.deleteSelected();
      return;
    }
    if (k === 'r' || k === 'R') {
      app.rotateSelected();
      return;
    }
    if (k === 'f' || k === 'F') {
      app.fit();
      return;
    }
    const step = e.shiftKey ? 10 : 1;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    if (arrows[k] && app.st.sel) {
      e.preventDefault();
      app.nudgeSelected(...arrows[k]);
    }
  });
}
