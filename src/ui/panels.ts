import { CATALOG } from '../catalog/catalog';
import { footprint, polygonArea, polygonBounds, rectPolygon, toTatami, TATAMI_M2 } from '../geometry/geometry';
import { ROOM_KINDS, type CatalogItem, type Furniture, type Opening, type Room, type RoomKind } from '../model/types';
import { ROOM_KIND_LABEL } from '../render/render';
import type { App } from './app';
import { $, fmt, h, toast } from './dom';

const clampNum = (v: string, min: number, max: number): number | null => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

const isRect = (r: Room) => {
  if (r.points.length !== 4) return false;
  const b = polygonBounds(r.points);
  return r.points.every((p) => (p.x === b.x || p.x === b.x + b.w) && (p.y === b.y || p.y === b.y + b.h));
};

// ---------- カタログ ----------

let catalogSig = '';
export function renderCatalog(app: App) {
  const sig = app.st.custom.map((c) => c.id).join(',');
  if (sig === catalogSig && $('#catalog').childElementCount) return;
  catalogSig = sig;

  const groups = new Map<string, CatalogItem[]>();
  for (const c of [...app.st.custom, ...CATALOG]) {
    if (!groups.has(c.category)) groups.set(c.category, []);
    groups.get(c.category)!.push(c);
  }
  const out: HTMLElement[] = [];
  for (const [cat, items] of groups) {
    out.push(
      h(
        'div',
        { class: 'cat-group' },
        h('h4', {}, cat),
        h(
          'div',
          { class: 'cat-grid' },
          ...items.map((it) => {
            const isCustom = app.st.custom.some((c) => c.id === it.id);
            const btn = h(
              'button',
              {
                class: 'cat-item',
                title: `${it.name} を配置`,
                onclick: () => {
                  app.addFurniture(it);
                  document.dispatchEvent(new Event('madorie:added'));
                  // タブレット幅ではカタログが図面の下にあるので、図面まで戻す
                  if (matchMedia('(min-width: 701px) and (max-width: 1000px)').matches)
                    $('.canvas-wrap').scrollIntoView({ behavior: 'smooth', block: 'end' });
                },
              },
              h('span', { class: 'swatch', style: `background:${it.color}` }),
              h('span', { class: 'nm' }, it.name),
              h('span', { class: 'sz' }, `${it.w}×${it.d}cm`),
            );
            if (isCustom)
              btn.append(
                h(
                  'span',
                  {
                    class: 'del',
                    role: 'button',
                    title: '登録を削除',
                    onclick: (e: Event) => {
                      e.stopPropagation();
                      app.removeCustom(it.id);
                    },
                  },
                  '×',
                ),
              );
            return btn;
          }),
        ),
      ),
    );
  }
  $('#catalog').replaceChildren(...out);
}

// ---------- 選択中のプロパティ ----------

let propsKey: string | null = null;
let refreshProps: (() => void) | null = null;

function field(label: string, input: HTMLElement) {
  return h('label', {}, label, input);
}

function numInput(name: string, value: number, min: number, max: number, onCommit: (n: number) => void, step = 1) {
  const el = h('input', { type: 'number', name, min, max, step, value: fmt(value) });
  el.addEventListener('change', () => {
    const n = clampNum(el.value, min, max);
    if (n === null) {
      toast(`${min}〜${max} の数値を入れてください`);
      return;
    }
    onCommit(n);
  });
  return el;
}

/** フォーカス中でない入力欄だけ値を更新する */
const setIfIdle = (root: HTMLElement, name: string, v: string) => {
  const el = root.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`);
  if (el && document.activeElement !== el) el.value = v;
};

function furnitureProps(app: App, f: Furniture, root: HTMLElement) {
  const upd = (fn: (x: Furniture) => void) =>
    app.update((p) => {
      const t = p.furniture.find((x) => x.id === f.id);
      if (t) fn(t);
    });
  const name = h('input', { name: 'name', maxlength: 40, value: f.name });
  name.addEventListener('change', () => upd((x) => (x.name = name.value.slice(0, 40) || '家具')));
  const color = h('input', { name: 'color', type: 'color', value: f.color });
  color.addEventListener('change', () => upd((x) => (x.color = /^#[0-9a-f]{6}$/i.test(color.value) ? color.value : x.color)));
  const badge = h('span', { class: 'badge' });

  root.append(
    h('div', { class: 'props-title' }, h('strong', {}, '家具'), badge),
    h(
      'div',
      { class: 'form' },
      field('名前', name),
      h(
        'div',
        { class: 'row2' },
        field('幅 cm', numInput('w', f.w, 1, 2000, (n) => upd((x) => (x.w = n)))),
        field('奥行 cm', numInput('d', f.d, 1, 2000, (n) => upd((x) => (x.d = n)))),
      ),
      field('色', color),
      h(
        'div',
        { class: 'btns' },
        h('button', { onclick: () => app.rotateSelected(), title: 'R' }, '⟳ 回転'),
        h('button', { onclick: () => app.duplicateSelected(), title: 'Ctrl+D' }, '複製'),
        h('button', {
          onclick: () => {
            const cur = app.plan.furniture.find((x) => x.id === f.id);
            if (!cur) return;
            app.saveCustom({ name: cur.name, w: cur.w, d: cur.d, color: cur.color, icon: cur.icon });
            toast('「手持ちの家具」に登録しました');
          },
        }, '登録'),
        h('button', { class: 'danger', onclick: () => app.deleteSelected(), title: 'Delete' }, '削除'),
      ),
    ),
  );
  return () => {
    const cur = app.plan.furniture.find((x) => x.id === f.id);
    if (!cur) return;
    setIfIdle(root, 'name', cur.name);
    setIfIdle(root, 'w', fmt(cur.w));
    setIfIdle(root, 'd', fmt(cur.d));
    setIfIdle(root, 'color', cur.color);
    const is = app.issues.get(cur.id);
    const msg = is?.outside ? '部屋に収まっていない' : is?.overlap ? '他の家具と重なり' : '配置OK';
    badge.textContent = msg;
    badge.className = `badge ${is && (is.outside || is.overlap) ? 'bad' : 'ok'}`;
  };
}

/** 図面に書かれた帖数から、下絵ごと全体の縮尺を合わせる */
function calibBox(app: App, r: Room) {
  const input = h('input', { name: 'calibTatami', type: 'number', min: 0.5, max: 200, step: 0.1, placeholder: '例: 6' });
  const run = () => {
    const n = clampNum(input.value, 0.5, 200);
    if (n === null) {
      toast('図面に書かれた帖数（0.5〜200）を入れてください');
      return;
    }
    app.calibrateByRoomTatami(r.id, n);
    input.value = '';
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') run();
  });
  return h(
    'div',
    { class: 'calib' },
    h('h4', {}, '帖数で縮尺を合わせる'),
    h('p', { class: 'hint' }, '寸法が書いていない間取り図用。図面に書かれたこの部屋の帖数を入れると、下絵とすべての部屋の縮尺を合わせます。'),
    h('div', { class: 'inline-input' }, input, h('span', {}, '帖'), h('button', { class: 'primary', onclick: run }, '合わせる')),
  );
}

function roomProps(app: App, r: Room, root: HTMLElement) {
  const upd = (fn: (x: Room) => void) =>
    app.update((p) => {
      const t = p.rooms.find((x) => x.id === r.id);
      if (t) fn(t);
    });
  const name = h('input', { name: 'name', maxlength: 40, value: r.name });
  name.addEventListener('change', () => upd((x) => (x.name = name.value.slice(0, 40) || '部屋')));
  const kind = h('select', { name: 'kind' }, ...ROOM_KINDS.map((k) => h('option', { value: k, selected: k === r.kind }, ROOM_KIND_LABEL[k])));
  kind.addEventListener('change', () => upd((x) => (x.kind = (ROOM_KINDS as readonly string[]).includes(kind.value) ? (kind.value as RoomKind) : x.kind)));
  const area = h('div', { class: 'stat' });
  const sizeBox = h('div', {});

  const resize = (w: number, d: number) =>
    upd((x) => {
      const b = polygonBounds(x.points);
      x.points = rectPolygon({ x: b.x, y: b.y, w, h: d });
    });

  root.append(
    h('div', { class: 'props-title' }, h('strong', {}, '部屋'), h('span', { class: 'badge' }, `${r.points.length}角形`)),
    h(
      'div',
      { class: 'form' },
      field('名前', name),
      field('種類', kind),
      sizeBox,
      area,
      h('p', { class: 'hint' }, '角（●）や辺（■）をドラッグして形を変えられます。'),
      calibBox(app, r),
      h('div', { class: 'btns' }, h('button', { onclick: () => app.rotateSelected(), title: 'R' }, '⟳ 90°回転'), h('button', { class: 'danger', onclick: () => app.deleteSelected() }, '部屋を削除')),
    ),
  );
  let rectMode: boolean | null = null;
  return () => {
    const cur = app.plan.rooms.find((x) => x.id === r.id);
    if (!cur) return;
    const b = polygonBounds(cur.points);
    const a = polygonArea(cur.points);
    const rect = isRect(cur);
    if (rect !== rectMode) {
      rectMode = rect;
      sizeBox.replaceChildren();
      if (rect)
        sizeBox.append(
          h(
            'div',
            { class: 'row2' },
            field('幅 cm', numInput('w', b.w, 10, 5000, (n) => resize(n, polygonBounds(app.plan.rooms.find((x) => x.id === r.id)!.points).h))),
            field('奥行 cm', numInput('h', b.h, 10, 5000, (n) => resize(polygonBounds(app.plan.rooms.find((x) => x.id === r.id)!.points).w, n))),
          ),
          field(
            '帖数（奥行を保って幅を変更）',
            numInput('tatami', toTatami(a), 0.5, 200, (n) => {
              const bb = polygonBounds(app.plan.rooms.find((x) => x.id === r.id)!.points);
              resize(Math.round(((n * TATAMI_M2 * 10000) / bb.h) / 5) * 5, bb.h);
            }, 0.1),
          ),
        );
    }
    setIfIdle(root, 'name', cur.name);
    setIfIdle(root, 'kind', cur.kind);
    if (rect) {
      setIfIdle(root, 'w', fmt(b.w));
      setIfIdle(root, 'h', fmt(b.h));
      setIfIdle(root, 'tatami', fmt(toTatami(a)));
    }
    area.replaceChildren(h('span', {}, '面積'), h('b', {}, `${fmt(a, 2)}㎡（${fmt(toTatami(a))}帖）`));
  };
}

function openingProps(app: App, o: Opening, root: HTMLElement) {
  const upd = (fn: (x: Opening) => void) =>
    app.update((p) => {
      const t = p.openings.find((x) => x.id === o.id);
      if (t) fn(t);
    });
  root.append(
    h('div', { class: 'props-title' }, h('strong', {}, o.kind === 'door' ? 'ドア' : '窓')),
    h(
      'div',
      { class: 'form' },
      field('幅 cm', numInput('length', o.length, 10, 2000, (n) => upd((x) => (x.length = n)))),
      h(
        'div',
        { class: 'btns' },
        h('button', { onclick: () => app.rotateSelected() }, o.kind === 'door' ? '⟳ 向きを変える' : '⟳ 回転'),
        h('button', { class: 'danger', onclick: () => app.deleteSelected() }, '削除'),
      ),
    ),
  );
  return () => {
    const cur = app.plan.openings.find((x) => x.id === o.id);
    if (cur) setIfIdle(root, 'length', fmt(cur.length));
  };
}

export function renderProps(app: App) {
  const root = $('#props');
  const sel = app.st.sel;
  const obj = app.selected();
  const key = sel && obj ? `${sel.type}:${sel.id}` : '';
  if (key !== propsKey) {
    propsKey = key;
    root.replaceChildren();
    refreshProps = null;
    if (!sel || !obj) {
      root.append(
        h('div', { class: 'props-title' }, h('strong', {}, '選択中'), h('span', { class: 'badge' }, 'なし')),
        h('p', { class: 'hint' }, '家具や部屋をクリックすると、ここでサイズや名前を変えられます。'),
      );
    } else if (sel.type === 'furniture') refreshProps = furnitureProps(app, obj as Furniture, root);
    else if (sel.type === 'room') refreshProps = roomProps(app, obj as Room, root);
    else refreshProps = openingProps(app, obj as Opening, root);
  }
  refreshProps?.();
}

// ---------- 集計 ----------

export function renderSummary(app: App) {
  const p = app.plan;
  const floor = p.rooms.filter((r) => r.kind !== 'balcony');
  const total = floor.reduce((s, r) => s + polygonArea(r.points), 0);
  const furnArea = p.furniture.reduce((s, f) => {
    const fp = footprint(f);
    return s + (fp.w * fp.h) / 10000;
  }, 0);
  const selId = app.st.sel?.type === 'room' ? app.st.sel.id : null;

  $('#summary').replaceChildren(
    h('h3', {}, '集計'),
    h('div', { class: 'stat' }, h('span', {}, '床面積'), h('b', {}, `${fmt(total, 2)}㎡（${fmt(toTatami(total))}帖）`)),
    h('div', { class: 'stat' }, h('span', {}, '家具'), h('b', {}, `${p.furniture.length}点`)),
    h('div', { class: 'stat' }, h('span', {}, '家具が占める割合'), h('b', {}, total > 0 ? `${fmt((furnArea / total) * 100)}%` : '—')),
    ...(p.rooms.length === 0 ? [] : [h(
        'ul',
        { class: 'room-list' },
        ...p.rooms.map((r) => {
          const a = polygonArea(r.points);
          return h(
            'li',
            { class: r.id === selId ? 'sel' : undefined, onclick: () => app.select({ type: 'room', id: r.id }) },
            h('span', {}, r.name),
            h('span', {}, `${fmt(toTatami(a))}帖 ${fmt(a)}㎡`),
          );
        }),
      ),
    ]),
  );
}

// ---------- ステータスバー・ツールバー ----------

export function renderStatus(app: App) {
  const m = app.st.mode;
  const hint = $('#modeHint');
  hint.classList.toggle('on', m.type !== 'select');
  hint.textContent =
    m.type === 'draw'
      ? '描画中: クリックで角を追加、最初の点 / Enter で完成（Backspace 1点戻す・Esc 中止）'
      : m.type === 'calibrate'
        ? `縮尺合わせ: 長さが分かる 2 点をクリック（${m.points.length}/2）・Esc 中止`
        : '';
  let bad = 0;
  for (const v of app.issues.values()) if (v.overlap || v.outside) bad++;
  const iss = $('#issues');
  iss.textContent = app.plan.furniture.length ? (bad ? `⚠ 問題のある家具 ${bad} 点` : '✓ すべての家具が置けています') : '';
  iss.classList.toggle('bad', bad > 0);
  $('#zoomLabel').textContent = `${Math.round(app.st.view.scale * 100)}%`;

  ($('#btnUndo') as HTMLButtonElement).disabled = !app.canUndo;
  ($('#btnRedo') as HTMLButtonElement).disabled = !app.canRedo;
  ($('#btnClear') as HTMLButtonElement).disabled = app.isEmpty;
  const u = app.plan.underlay;
  ($('#btnCalibrate') as HTMLButtonElement).disabled = !u;
  ($('#btnUnderlayRemove') as HTMLButtonElement).disabled = !u;
  const op = $<HTMLInputElement>('#underlayOpacity');
  op.disabled = !u;
  if (u && document.activeElement !== op) op.value = String(u.opacity);
  const vis = $<HTMLInputElement>('#underlayVisible');
  vis.disabled = !u;
  vis.checked = !!u?.visible;
  $('#btnDrawRoom').classList.toggle('active', m.type === 'draw');
  $('#btnCalibrate').classList.toggle('active', m.type === 'calibrate');

  $('#empty').hidden = app.plan.rooms.length > 0 || !!u || m.type !== 'select';
}

// ---------- 図面上の操作バー ----------

let actionKey: string | null = null;
export function renderActionbar(app: App) {
  const bar = $('#actionbar');
  const m = app.st.mode;
  const sel = app.st.sel;
  const obj = app.selected();
  const key =
    m.type === 'draw'
      ? `draw:${m.points.length}`
      : m.type === 'calibrate'
        ? `cal:${m.points.length}:${app.plan.rooms.length}`
        : sel && obj
          ? `${sel.type}:${sel.id}:${'name' in obj ? obj.name : ''}`
          : '';
  if (key === actionKey) return;
  actionKey = key;

  const b = (label: string, fn: () => void, opt: { cls?: string; disabled?: boolean; title?: string } = {}) =>
    h('button', { class: opt.cls, disabled: opt.disabled, title: opt.title ?? label, onclick: fn }, label);
  const label = (t: string) => h('span', { class: 'ab-label' }, t);
  const items: HTMLElement[] = [];

  if (m.type === 'draw') {
    const n = m.points.length;
    items.push(
      label(n ? `角 ${n} 点` : 'タップで角を追加'),
      b('1点戻す', () => {
        m.points.pop();
        app.render();
      }, { disabled: n === 0 }),
      b('完成', () => app.finishDrawing(), { cls: 'primary', disabled: n < 3 }),
      b('中止', () => app.setMode({ type: 'select' })),
    );
  } else if (m.type === 'calibrate') {
    items.push(label(`長さが分かる2点をタップ（${m.points.length}/2）`));
    if (app.plan.underlay && app.plan.rooms.length === 0)
      items.push(b('寸法なし→なぞる', () => app.setMode({ type: 'draw', points: [], cursor: null }), { title: '部屋をなぞってから帖数で縮尺を合わせる' }));
    items.push(b('中止', () => app.setMode({ type: 'select' })));
  } else if (sel && obj) {
    const name = 'name' in obj ? obj.name : (obj as Opening).kind === 'door' ? 'ドア' : '窓';
    items.push(label(name));
    items.push(b('⟳ 回転', () => app.rotateSelected(), { title: '回転 (R)' }));
    if (sel.type === 'furniture') items.push(b('複製', () => app.duplicateSelected(), { title: '複製 (Ctrl+D)' }));
    items.push(b('詳細', () => document.dispatchEvent(new Event('madorie:details')), { cls: 'mobile-only', title: 'サイズ・名前を変える' }));
    items.push(b('削除', () => app.deleteSelected(), { cls: 'danger', title: '削除 (Delete)' }));
    items.push(b('✕', () => app.select(null), { title: '選択解除 (Esc)', cls: 'ghost' }));
  }
  bar.replaceChildren(...items);
  bar.hidden = items.length === 0;
}
