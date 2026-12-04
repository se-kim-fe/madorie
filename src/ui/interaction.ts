import { footprint, moveEdge, snap } from '../geometry/geometry';
import { magnetRect, magnetToWall } from '../geometry/magnet';
import type { Pt } from '../model/types';
import type { App } from './app';

type Drag =
  | { kind: 'pan'; startClient: Pt; startView: Pt; pendingSelect: { type: 'room'; id: string } | null; moved: boolean }
  | { kind: 'furniture'; id: string; offset: Pt; moved: boolean }
  | { kind: 'opening'; id: string; offset: Pt; moved: boolean }
  | { kind: 'room'; id: string; start: Pt; orig: Pt[]; moved: boolean }
  | { kind: 'vertex'; id: string; i: number; moved: boolean }
  | { kind: 'edge'; id: string; i: number; orig: Pt[]; moved: boolean };

const CLOSE_PX = 12;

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

  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 1) return;
    svg.focus({ preventScroll: true });
    const p = app.toWorld(e.clientX, e.clientY);
    const mode = app.st.mode;

    if (e.button === 0 && mode.type === 'draw') {
      const pts = mode.points;
      if (pts.length >= 3) {
        const first = pts[0];
        if (Math.hypot(first.x - p.x, first.y - p.y) * app.st.view.scale <= CLOSE_PX) {
          app.finishDrawing();
          return;
        }
      }
      pts.push(drawPoint(app, p, pts[pts.length - 1], e.shiftKey));
      app.render();
      return;
    }
    if (e.button === 0 && mode.type === 'calibrate') {
      mode.points.push(p);
      if (mode.points.length === 2) {
        const [a, b] = mode.points;
        app.render();
        onCalibrate(a, b);
      } else app.render();
      return;
    }

    const t = e.button === 1 ? null : target(e);
    svg.setPointerCapture(e.pointerId);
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
      moved: false,
    };
  });

  svg.addEventListener('pointermove', (e) => {
    const mode = app.st.mode;
    if (!drag && mode.type !== 'select') {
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
        const dx = e.clientX - drag.startClient.x;
        const dy = e.clientY - drag.startClient.y;
        if (!drag.moved && Math.hypot(dx, dy) < 3) return;
        drag.moved = true;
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
    if (!drag) return;
    const d = drag;
    drag = null;
    svg.classList.remove('panning');
    if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
    if (d.kind === 'pan') {
      if (!d.moved) app.select(d.pendingSelect);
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
