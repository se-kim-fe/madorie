import './styles.css';
import { cmPerPxFromTwoPoints } from './geometry/geometry';
import { FURNITURE_ICONS, type FurnitureIcon } from './model/types';
import { LAYOUT_TYPES, type LayoutType } from './templates/templates';
import { App } from './ui/app';
import { $, toast } from './ui/dom';
import { bindInteraction } from './ui/interaction';
import { exportPng, loadJson, loadUnderlay, saveJson } from './ui/io';
import { renderActionbar, renderCatalog, renderProps, renderStatus, renderSummary } from './ui/panels';

const svg = $<SVGSVGElement>('#canvas');
const app = new App(svg);

app.onChange(renderCatalog);
app.onChange(renderProps);
app.onChange(renderSummary);
app.onChange(renderStatus);
app.onChange(renderActionbar);

const btn = (sel: string, fn: () => void) => $(sel).addEventListener('click', fn);
/** パネルから何かを置いたとき（スマホではパネルを閉じて結果を見せる） */
const added = () => document.dispatchEvent(new Event('madorie:added'));

// ---- タブ ----
const showTab = (name: string) => {
  document.querySelectorAll<HTMLElement>('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll<HTMLElement>('.tabpanel').forEach((p) => (p.hidden = p.dataset.panel !== name));
};
document.querySelectorAll<HTMLElement>('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab!)));

// ---- 新規作成 ----
const newDialog = $<HTMLDialogElement>('#newDialog');
const newForm = $<HTMLFormElement>('#newForm');
const openNew = () => {
  newDialog.returnValue = '';
  newDialog.showModal();
};
newDialog.addEventListener('close', () => {
  if (newDialog.returnValue !== 'ok') return;
  const fd = new FormData(newForm);
  const type = String(fd.get('type'));
  const area = Number(fd.get('area'));
  if (!(LAYOUT_TYPES as readonly string[]).includes(type) || !(area >= 5 && area <= 500)) {
    toast('間取りと面積（5〜500㎡）を確認してください');
    return;
  }
  app.generate(type as LayoutType, area);
  toast(`${type}・${area}㎡ の間取りを作りました`);
});
btn('#btnNew', openNew);

// ---- 下絵 ----
const fileImage = $<HTMLInputElement>('#fileImage');
let fromImageFlow = false;
const pickImage = (flow: boolean) => {
  fromImageFlow = flow;
  fileImage.value = '';
  fileImage.click();
};
btn('#btnImage', () => pickImage(true));
btn('#btnUnderlayLoad', () => pickImage(false));
fileImage.addEventListener('change', async () => {
  const f = fileImage.files?.[0];
  if (!f) return;
  const u = await loadUnderlay(f);
  if (!u) return;
  if (fromImageFlow) {
    app.startOver({ rooms: [], openings: [], furniture: [], underlay: u });
  } else {
    app.plan.underlay = u;
    app.commit();
    app.fit();
  }
  showTab('plan');
  added();
  app.setMode({ type: 'calibrate', points: [], cursor: null });
  toast('寸法が書いてあれば、その両端の 2 点をクリック。書いていなければ Esc → 部屋を1つなぞって帖数で合わせます', 7000);
});

const calibDialog = $<HTMLDialogElement>('#calibDialog');
const calibInput = $<HTMLInputElement>('#calibInput');
let calibPts: [{ x: number; y: number }, { x: number; y: number }] | null = null;
calibDialog.addEventListener('close', () => {
  const pts = calibPts;
  calibPts = null;
  const u = app.plan.underlay;
  app.setMode({ type: 'select' });
  if (calibDialog.returnValue !== 'ok' || !pts || !u) return;
  const real = Number(calibInput.value);
  // 世界座標上の 2 点 → 画像上のピクセル距離
  const a = { x: (pts[0].x - u.x) / u.cmPerPx, y: (pts[0].y - u.y) / u.cmPerPx };
  const b = { x: (pts[1].x - u.x) / u.cmPerPx, y: (pts[1].y - u.y) / u.cmPerPx };
  const k = cmPerPxFromTwoPoints(a, b, real);
  if (!k) {
    toast('2 点が近すぎるか、長さが不正です');
    return;
  }
  u.cmPerPx = k;
  app.commit();
  app.fit();
  const widthM = (u.pxW * k) / 100;
  toast(`縮尺を合わせました（図面の横幅 ${widthM.toFixed(1)}m）。「形を描いて追加」で部屋をなぞってください`, 5000);
  if (app.plan.rooms.length === 0) app.setMode({ type: 'draw', points: [], cursor: null });
});
bindInteraction(app, (a, b) => {
  calibPts = [a, b];
  calibInput.value = '';
  calibDialog.returnValue = '';
  calibDialog.showModal();
  // クリック直後は SVG にフォーカスが戻るので、次のフレームで入力欄へ移す
  setTimeout(() => calibInput.focus(), 0);
});

btn('#btnCalibrate', () => {
  if (!app.plan.underlay) return;
  app.setMode(app.st.mode.type === 'calibrate' ? { type: 'select' } : { type: 'calibrate', points: [], cursor: null });
  added();
});
$<HTMLInputElement>('#underlayOpacity').addEventListener('input', (e) => {
  const u = app.plan.underlay;
  if (!u) return;
  u.opacity = Number((e.target as HTMLInputElement).value);
  app.render();
});
$<HTMLInputElement>('#underlayOpacity').addEventListener('change', () => app.commit());
$<HTMLInputElement>('#underlayVisible').addEventListener('change', (e) => {
  const u = app.plan.underlay;
  if (!u) return;
  u.visible = (e.target as HTMLInputElement).checked;
  app.commit();
});
btn('#btnUnderlayRemove', () => {
  if (!app.plan.underlay) return;
  app.update((p) => delete p.underlay);
});

// ---- 部屋・建具 ----
btn('#btnAddRoom', () => (app.addRoom(), added()));
btn('#btnDrawRoom', () => {
  app.setMode(app.st.mode.type === 'draw' ? { type: 'select' } : { type: 'draw', points: [], cursor: null });
  added();
});
btn('#btnAddDoor', () => (app.addOpening('door'), added()));
btn('#btnAddWindow', () => (app.addOpening('window'), added()));

// ---- 手持ち家具 ----
const customForm = $<HTMLFormElement>('#customForm');
customForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const fd = new FormData(customForm);
  const name = String(fd.get('name') ?? '').trim().slice(0, 40);
  const w = Number(fd.get('w'));
  const d = Number(fd.get('d'));
  const color = String(fd.get('color'));
  const icon = String(fd.get('icon'));
  if (!name || !(w >= 1 && w <= 2000) || !(d >= 1 && d <= 2000) || !/^#[0-9a-f]{6}$/i.test(color)) {
    toast('名前と寸法（1〜2000cm）を確認してください');
    return;
  }
  const item = app.saveCustom({ name, w, d, color, icon: FURNITURE_ICONS.includes(icon as FurnitureIcon) ? (icon as FurnitureIcon) : 'plain' });
  app.addFurniture(item);
  customForm.reset();
  added();
});

// ---- 表示設定 ----
$<HTMLSelectElement>('#snapSelect').addEventListener('change', (e) => {
  app.st.snap = Number((e.target as HTMLSelectElement).value);
});
$<HTMLInputElement>('#toggleMagnet').addEventListener('change', (e) => (app.st.magnet = (e.target as HTMLInputElement).checked));
$<HTMLInputElement>('#toggleDims').addEventListener('change', (e) => {
  app.st.showDims = (e.target as HTMLInputElement).checked;
  app.render();
});

// ---- ツールバー ----
btn('#btnUndo', () => app.undo());
btn('#btnRedo', () => app.redo());
btn('#btnFit', () => app.fit());
btn('#zoomIn', () => app.zoomBy(1.25));
btn('#zoomOut', () => app.zoomBy(0.8));
btn('#zoomFit', () => app.fit());
btn('#btnClear', () => {
  if (app.isEmpty) return;
  if (!confirm('間取り・家具・下絵をすべて削除します。よろしいですか？\n（「戻す」で元に戻せます）')) return;
  app.clearAll();
  toast('すべて削除しました（「戻す」で元に戻せます）');
});
btn('#btnSave', () => saveJson(app));
btn('#btnPng', () => void exportPng(app));
const fileProject = $<HTMLInputElement>('#fileProject');
btn('#btnLoad', () => {
  fileProject.value = '';
  fileProject.click();
});
fileProject.addEventListener('change', () => {
  const f = fileProject.files?.[0];
  if (f) void loadJson(app, f);
});

document.querySelectorAll<HTMLElement>('#empty [data-act]').forEach((b) =>
  b.addEventListener('click', () => (b.dataset.act === 'new' ? openNew() : pickImage(true))),
);

new ResizeObserver(() => app.render()).observe(svg);
app.fit();

// Enter で「キャンセル」が押されないよう、キャンセルは submit ボタンにしない
document.querySelectorAll<HTMLButtonElement>('dialog [data-close]').forEach((b) =>
  b.addEventListener('click', () => b.closest('dialog')?.close('cancel')),
);

// ---- スマホ: その他メニュー ----
const more = $('#toolbarMore');
const moreBtn = $('#btnMore');
const setMore = (open: boolean) => {
  more.classList.toggle('open', open);
  moreBtn.setAttribute('aria-expanded', String(open));
};
moreBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  setMore(!more.classList.contains('open'));
});
more.addEventListener('click', () => setMore(false));
document.addEventListener('click', (e) => {
  if (!more.contains(e.target as Node) && e.target !== moreBtn) setMore(false);
});

// ---- スマホ: 下から出るパネル ----
const isPhone = () => matchMedia('(max-width: 700px)').matches;
const sheetLeft = $('#sheetLeft');
const sheetRight = $('#sheetRight');
let openSheet: string | null = null;
const navButtons = document.querySelectorAll<HTMLButtonElement>('.mobile-nav [data-sheet]');
const closeSheets = () => {
  openSheet = null;
  sheetLeft.classList.remove('open');
  sheetRight.classList.remove('open');
  navButtons.forEach((b) => b.classList.remove('active'));
};
const showSheet = (name: string) => {
  if (openSheet === name) {
    closeSheets();
    return;
  }
  closeSheets();
  openSheet = name;
  if (name === 'info') sheetRight.classList.add('open');
  else {
    showTab(name);
    sheetLeft.classList.add('open');
  }
  navButtons.forEach((b) => b.classList.toggle('active', b.dataset.sheet === name));
};
navButtons.forEach((b) => b.addEventListener('click', () => showSheet(b.dataset.sheet!)));
document.querySelectorAll('[data-sheet-close]').forEach((b) => b.addEventListener('click', closeSheets));
// 図面に触れたらパネルを閉じる
svg.addEventListener('pointerdown', () => {
  if (isPhone() && openSheet) closeSheets();
});
// パネル内で家具や部屋を追加したら、置いた結果が見えるよう閉じる
document.addEventListener('madorie:added', () => {
  if (isPhone()) closeSheets();
});
// 操作バーの「詳細」
document.addEventListener('madorie:details', () => showSheet('info'));
