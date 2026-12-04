import type { Underlay } from '../model/types';
import { renderPlan } from '../render/render';
import { isAllowedImageDataUrl, parseProject, serializeProject } from '../storage/storage';
import type { App } from './app';
import { download, SVG_NS, toast } from './dom';

const stamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
};

export function saveJson(app: App) {
  const text = serializeProject({ plan: app.plan, custom: app.st.custom });
  download(`madorie-${stamp()}.json`, new Blob([text], { type: 'application/json' }));
}

export async function loadJson(app: App, file: File) {
  if (file.size > 30 * 1024 * 1024) {
    toast('ファイルが大きすぎます');
    return;
  }
  try {
    const p = parseProject(await file.text());
    app.replacePlan(p.plan, p.custom);
    toast('読み込みました');
  } catch (e) {
    toast(`読み込めませんでした: ${(e as Error).message}`, 5000);
  }
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('画像を開けません'));
    img.src = src;
  });

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('読み込みに失敗しました'));
    r.readAsDataURL(file);
  });

const MAX_SIDE = 2000;

/**
 * 間取り画像を読み込み、ブラウザ内で縮小・JPEG 化して下絵にする。
 * 画像は外部に送信しない。
 */
export async function loadUnderlay(file: File): Promise<Underlay | null> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
    toast('PNG / JPEG / WebP / GIF の画像を選んでください');
    return null;
  }
  if (file.size > 25 * 1024 * 1024) {
    toast('画像が大きすぎます（25MB まで）');
    return null;
  }
  try {
    const img = await loadImage(await readAsDataUrl(file));
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k));
    const hgt = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = hgt;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, hgt);
    ctx.drawImage(img, 0, 0, w, hgt);
    const src = c.toDataURL('image/jpeg', 0.85);
    if (!isAllowedImageDataUrl(src)) throw new Error('画像の変換に失敗しました');
    // 縮尺は仮に「画像の横幅 = 10m」としておき、あとで 2 点で合わせる
    return { src, pxW: w, pxH: hgt, x: 0, y: 0, cmPerPx: 1000 / w, opacity: 0.55, visible: true };
  } catch (e) {
    toast((e as Error).message);
    return null;
  }
}

/** 間取りと家具を PNG で書き出す */
export async function exportPng(app: App) {
  const b = app.contentBounds();
  if (!b) {
    toast('書き出す内容がありません');
    return;
  }
  const pad = 40;
  const vb = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
  const pxPerCm = Math.min(3, 4000 / Math.max(vb.w, vb.h));
  const W = Math.round(vb.w * pxPerCm);
  const H = Math.round(vb.h * pxPerCm);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('xmlns', SVG_NS);
  svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  svg.setAttribute('width', String(W));
  svg.setAttribute('height', String(H));
  renderPlan(svg, { ...app.st, sel: null, mode: { type: 'select' } }, app.issues, { forExport: true });

  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  try {
    const img = await loadImage(url);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, 0, 0, W, H);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    if (!blob) throw new Error('PNG を作れませんでした');
    download(`madorie-${stamp()}.png`, blob);
  } catch (e) {
    toast((e as Error).message);
  } finally {
    URL.revokeObjectURL(url);
  }
}
