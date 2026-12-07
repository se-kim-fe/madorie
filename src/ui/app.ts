import { footprint, pointInPolygon, polygonBounds, rectPolygon, rotatePolygon90, snap } from '../geometry/geometry';
import { clonePlan } from '../model/clone';
import { History } from '../model/history';
import { clampScale, MAX_SCALE, MIN_SCALE, zoomLimits, type ZoomLimits } from '../geometry/view';
import { calibrateByTatami } from '../model/scale';
import { newId } from '../model/id';
import { duplicateFurniture, findIssues, nextRotation, rotateFurniture, type Issue } from '../model/ops';
import type { CatalogItem, Furniture, Plan, Pt, Rect } from '../model/types';
import { emptyPlan } from '../model/types';
import { renderPlan } from '../render/render';
import { loadLocal, saveLocal } from '../storage/storage';
import { generateLayout, type LayoutType } from '../templates/templates';
import { toast } from './dom';
import type { Mode, Selection, State } from './state';

type Listener = (app: App) => void;

export class App {
  st: State;
  issues = new Map<string, Issue>();
  private history: History<Plan>;
  private listeners: Listener[] = [];
  private warnedQuota = false;

  constructor(readonly svg: SVGSVGElement) {
    const saved = loadLocal();
    this.st = {
      plan: saved?.plan ?? emptyPlan(),
      custom: saved?.custom ?? [],
      sel: null,
      mode: { type: 'select' },
      view: { x: -100, y: -100, scale: 1 },
      snap: 10,
      magnet: true,
      showDims: true,
    };
    this.history = new History(this.st.plan, 100, clonePlan);
  }

  get plan() {
    return this.st.plan;
  }
  get canUndo() {
    return this.history.canUndo;
  }
  get canRedo() {
    return this.history.canRedo;
  }

  onChange(fn: Listener) {
    this.listeners.push(fn);
  }

  /** 画面を描き直す（履歴には積まない） */
  render() {
    this.issues = findIssues(this.st.plan);
    const r = this.svg.getBoundingClientRect();
    const { x, y, scale } = this.st.view;
    this.svg.setAttribute('viewBox', `${x} ${y} ${r.width / scale} ${r.height / scale}`);
    renderPlan(this.svg, this.st, this.issues, { viewportW: r.width, viewportH: r.height });
    for (const fn of this.listeners) fn(this);
  }

  /** 現在の plan を履歴に積んで保存する */
  commit() {
    this.history.push(this.st.plan);
    this.persist();
    this.render();
  }

  /** plan を変更して確定する */
  update(fn: (p: Plan) => void) {
    fn(this.st.plan);
    this.commit();
  }

  persist() {
    if (!saveLocal({ plan: this.st.plan, custom: this.st.custom }) && !this.warnedQuota) {
      this.warnedQuota = true;
      toast('ブラウザの保存容量を超えました。「保存」で JSON に書き出してください。', 5000);
    }
  }

  undo() {
    this.st.plan = this.history.undo();
    this.afterHistoryMove();
  }
  redo() {
    this.st.plan = this.history.redo();
    this.afterHistoryMove();
  }
  private afterHistoryMove() {
    if (this.st.sel && !this.selected()) this.st.sel = null;
    this.persist();
    this.render();
  }

  /** 読み込み・新規作成など、履歴を作り直す置き換え */
  replacePlan(plan: Plan, custom?: CatalogItem[]) {
    this.st.plan = plan;
    if (custom) this.st.custom = custom;
    this.st.sel = null;
    this.st.mode = { type: 'select' };
    this.history.reset(plan);
    this.persist();
    this.fit();
  }

  /** 今の内容を丸ごと置き換える。履歴は残すので「戻す」で復元できる。 */
  startOver(plan: Plan) {
    this.st.plan = plan;
    this.st.sel = null;
    this.st.mode = { type: 'select' };
    this.svg.classList.remove('crosshair');
    this.history.push(plan);
    this.persist();
    this.fit();
  }

  get isEmpty() {
    const p = this.st.plan;
    return !p.rooms.length && !p.openings.length && !p.furniture.length && !p.underlay;
  }

  /** 部屋・建具・家具・下絵をすべて消す（登録した手持ち家具は残す） */
  clearAll() {
    this.startOver(emptyPlan());
  }

  select(sel: Selection) {
    this.st.sel = sel;
    this.render();
  }

  selected() {
    const s = this.st.sel;
    if (!s) return undefined;
    const p = this.st.plan;
    if (s.type === 'furniture') return p.furniture.find((x) => x.id === s.id);
    if (s.type === 'room') return p.rooms.find((x) => x.id === s.id);
    return p.openings.find((x) => x.id === s.id);
  }

  setMode(mode: Mode) {
    this.st.mode = mode;
    this.svg.classList.toggle('crosshair', mode.type !== 'select');
    this.render();
  }

  // ---- 表示 ----

  viewportSize() {
    const r = this.svg.getBoundingClientRect();
    return { w: Math.max(1, r.width), h: Math.max(1, r.height) };
  }

  viewCenter(): Pt {
    const { w, h } = this.viewportSize();
    return { x: this.st.view.x + w / 2 / this.st.view.scale, y: this.st.view.y + h / 2 / this.st.view.scale };
  }

  toWorld(clientX: number, clientY: number): Pt {
    const r = this.svg.getBoundingClientRect();
    return { x: this.st.view.x + (clientX - r.left) / this.st.view.scale, y: this.st.view.y + (clientY - r.top) / this.st.view.scale };
  }

  zoomAt(clientX: number, clientY: number, factor: number) {
    const before = this.toWorld(clientX, clientY);
    const scale = clampScale(this.st.view.scale * factor, this.zoomLimits());
    const r = this.svg.getBoundingClientRect();
    this.st.view = { scale, x: before.x - (clientX - r.left) / scale, y: before.y - (clientY - r.top) / scale };
    this.render();
  }

  /** 画面中央を基準に拡大縮小 */
  zoomBy(factor: number) {
    const r = this.svg.getBoundingClientRect();
    this.zoomAt(r.left + r.width / 2, r.top + r.height / 2, factor);
  }

  contentBounds(): Rect | null {
    const p = this.st.plan;
    const pts: Pt[] = [];
    for (const r of p.rooms) pts.push(...r.points);
    for (const f of p.furniture) pts.push(...rectPolygon(footprint(f)));
    if (p.underlay?.visible) {
      const u = p.underlay;
      pts.push({ x: u.x, y: u.y }, { x: u.x + u.pxW * u.cmPerPx, y: u.y + u.pxH * u.cmPerPx });
    }
    return pts.length ? polygonBounds(pts) : null;
  }

  /** 全体が収まる倍率（内容が無ければ null） */
  fitScale(): number | null {
    const b = this.contentBounds();
    if (!b) return null;
    const { w, h } = this.viewportSize();
    const pad = 60;
    return clampScale(Math.min((w - pad * 2) / Math.max(b.w, 1), (h - pad * 2 - 30) / Math.max(b.h, 1)));
  }

  /** 拡大縮小できる範囲（全体表示の倍率が基準） */
  zoomLimits(): ZoomLimits {
    const f = this.fitScale();
    return f ? zoomLimits(f) : { min: MIN_SCALE, max: MAX_SCALE };
  }

  fit() {
    const b = this.contentBounds();
    const { w, h } = this.viewportSize();
    const scale = this.fitScale();
    if (!b || !scale) {
      this.st.view = { scale: 1, x: -w / 2, y: -h / 2 };
    } else {
      this.st.view = { scale, x: b.x + b.w / 2 - w / 2 / scale, y: b.y + b.h / 2 - (h - 30) / 2 / scale };
    }
    this.render();
  }

  // ---- 編集操作 ----

  /** 既存の内容は消して、テンプレから作り直す */
  generate(type: LayoutType, areaM2: number) {
    const rooms = generateLayout(type, areaM2);
    const plan: Plan = { rooms, openings: [], furniture: [] };
    // 玄関に入口ドアを付ける
    const ent = rooms.find((r) => r.kind === 'entrance');
    if (ent) {
      const b = polygonBounds(ent.points);
      plan.openings.push({ id: newId('o'), kind: 'door', x: b.x + b.w / 2, y: b.y, length: Math.min(80, b.w - 10), rot: 0 });
    }
    this.startOver(plan);
  }

  /** 家具を画面中央付近の空いている床に置く */
  addFurniture(item: Pick<CatalogItem, 'name' | 'w' | 'd' | 'color' | 'icon'>) {
    const c = this.viewCenter();
    const g = this.st.snap || 1;
    let left = snap(c.x - item.w / 2, g);
    let top = snap(c.y - item.d / 2, g);
    // 画面中央が部屋の中なら、その部屋の外接矩形に収まるよう寄せる（スナップ後に行う）
    const room = this.st.plan.rooms.find((r) => r.kind !== 'balcony' && pointInPolygon(c, r.points));
    if (room) {
      const b = polygonBounds(room.points);
      if (b.w >= item.w) left = Math.min(Math.max(left, b.x), b.x + b.w - item.w);
      if (b.h >= item.d) top = Math.min(Math.max(top, b.y), b.y + b.h - item.d);
    }
    const f: Furniture = {
      id: newId('f'),
      name: item.name,
      icon: item.icon,
      w: item.w,
      d: item.d,
      rot: 0,
      color: item.color,
      x: left + item.w / 2,
      y: top + item.d / 2,
    };
    this.st.plan.furniture.push(f);
    this.st.sel = { type: 'furniture', id: f.id };
    this.commit();
  }

  addRoom() {
    const c = this.viewCenter();
    const g = this.st.snap || 10;
    const n = this.st.plan.rooms.length + 1;
    const room = { id: newId('r'), name: `部屋${n}`, kind: 'room' as const, points: rectPolygon({ x: snap(c.x - 150, g), y: snap(c.y - 150, g), w: 300, h: 300 }) };
    this.st.plan.rooms.push(room);
    this.st.sel = { type: 'room', id: room.id };
    this.commit();
  }

  addOpening(kind: 'door' | 'window') {
    const c = this.viewCenter();
    const o = { id: newId('o'), kind, x: Math.round(c.x), y: Math.round(c.y), length: kind === 'door' ? 80 : 120, rot: 0 as const };
    this.st.plan.openings.push(o);
    this.st.sel = { type: 'opening', id: o.id };
    this.commit();
  }

  finishDrawing() {
    const m = this.st.mode;
    if (m.type !== 'draw') return;
    const points = m.points.filter((p, i, a) => i === 0 || p.x !== a[i - 1].x || p.y !== a[i - 1].y);
    if (points.length > 1 && points[0].x === points[points.length - 1].x && points[0].y === points[points.length - 1].y) points.pop();
    this.st.mode = { type: 'select' };
    this.svg.classList.remove('crosshair');
    if (points.length < 3) {
      toast('3 点以上クリックしてください');
      this.render();
      return;
    }
    const room = { id: newId('r'), name: `部屋${this.st.plan.rooms.length + 1}`, kind: 'room' as const, points };
    this.st.plan.rooms.push(room);
    this.st.sel = { type: 'room', id: room.id };
    this.commit();
    toast('部屋を追加しました。右のパネルで名前や種類を変えられます');
  }

  /** 部屋の帖数（図面の表記）から図面全体の縮尺を合わせる */
  calibrateByRoomTatami(roomId: string, tatami: number) {
    const next = calibrateByTatami(this.st.plan, roomId, tatami);
    if (!next) {
      toast('縮尺を合わせられませんでした');
      return;
    }
    this.st.plan = next;
    this.commit();
    this.fit();
    const room = next.rooms.find((r) => r.id === roomId);
    toast(`${room?.name ?? '部屋'}が ${tatami}帖 になるよう縮尺を合わせました`);
  }

  rotateSelected() {
    const s = this.st.sel;
    if (!s) return;
    if (s.type === 'furniture') {
      this.update((p) => (p.furniture = p.furniture.map((f) => (f.id === s.id ? rotateFurniture(f) : f))));
    } else if (s.type === 'opening') {
      this.update((p) => (p.openings = p.openings.map((o) => (o.id === s.id ? { ...o, rot: nextRotation(o.rot) } : o))));
    } else if (s.type === 'room') {
      this.update((p) => (p.rooms = p.rooms.map((r) => (r.id === s.id ? { ...r, points: rotatePolygon90(r.points) } : r))));
    }
  }

  duplicateSelected() {
    const s = this.st.sel;
    if (s?.type !== 'furniture') return;
    const f = this.st.plan.furniture.find((x) => x.id === s.id);
    if (!f) return;
    const d = duplicateFurniture(f);
    this.st.plan.furniture.push(d);
    this.st.sel = { type: 'furniture', id: d.id };
    this.commit();
  }

  deleteSelected() {
    const s = this.st.sel;
    if (!s) return;
    this.st.sel = null;
    this.update((p) => {
      if (s.type === 'furniture') p.furniture = p.furniture.filter((x) => x.id !== s.id);
      if (s.type === 'room') p.rooms = p.rooms.filter((x) => x.id !== s.id);
      if (s.type === 'opening') p.openings = p.openings.filter((x) => x.id !== s.id);
    });
  }

  nudgeSelected(dx: number, dy: number) {
    const s = this.st.sel;
    if (!s) return;
    this.update((p) => {
      if (s.type === 'furniture') p.furniture = p.furniture.map((f) => (f.id === s.id ? { ...f, x: f.x + dx, y: f.y + dy } : f));
      if (s.type === 'opening') p.openings = p.openings.map((o) => (o.id === s.id ? { ...o, x: o.x + dx, y: o.y + dy } : o));
      if (s.type === 'room')
        p.rooms = p.rooms.map((r) => (r.id === s.id ? { ...r, points: r.points.map((q) => ({ x: q.x + dx, y: q.y + dy })) } : r));
    });
  }

  saveCustom(item: Omit<CatalogItem, 'id' | 'category'>) {
    const c: CatalogItem = { ...item, id: newId('c'), category: '手持ちの家具' };
    this.st.custom.push(c);
    this.persist();
    for (const fn of this.listeners) fn(this);
    return c;
  }

  removeCustom(id: string) {
    this.st.custom = this.st.custom.filter((c) => c.id !== id);
    this.persist();
    for (const fn of this.listeners) fn(this);
  }
}
