import { FURNITURE_ICONS, ROOM_KINDS, type FurnitureIcon, type CatalogItem, type Furniture, type Opening, type Plan, type Pt, type Room, type RoomKind, type Rotation, type Underlay } from '../model/types';

export interface Project {
  plan: Plan;
  custom: CatalogItem[];
}

const VERSION = 1;
const STORAGE_KEY = 'madorie:project';
const MAX_COORD = 1e6;

class InvalidProject extends Error {}
const fail = (msg: string): never => {
  throw new InvalidProject(msg);
};

const obj = (v: unknown, at: string): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : fail(`${at}: object ではありません`);
const arr = (v: unknown, at: string): unknown[] => (Array.isArray(v) ? v : fail(`${at}: 配列ではありません`));
const num = (v: unknown, at: string, min = -MAX_COORD, max = MAX_COORD): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fail(`${at}: 数値が不正です`);
const str = (v: unknown, at: string, maxLen = 100): string =>
  typeof v === 'string' && v.length <= maxLen ? v : fail(`${at}: 文字列が不正です`);
const color = (v: unknown, at: string): string =>
  typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fail(`${at}: 色が不正です`);
const rot = (v: unknown, at: string): Rotation =>
  v === 0 || v === 90 || v === 180 || v === 270 ? v : fail(`${at}: 回転が不正です`);
const bool = (v: unknown, at: string): boolean => (typeof v === 'boolean' ? v : fail(`${at}: 真偽値が不正です`));

const pt = (v: unknown, at: string): Pt => {
  const o = obj(v, at);
  return { x: num(o.x, `${at}.x`), y: num(o.y, `${at}.y`) };
};

const room = (v: unknown, at: string): Room => {
  const o = obj(v, at);
  const kind = ROOM_KINDS.includes(o.kind as RoomKind) ? (o.kind as RoomKind) : fail(`${at}.kind: 不正です`);
  const points = arr(o.points, `${at}.points`).map((p, i) => pt(p, `${at}.points[${i}]`));
  if (points.length < 3 || points.length > 200) fail(`${at}.points: 頂点数が不正です`);
  return { id: str(o.id, `${at}.id`), name: str(o.name, `${at}.name`), kind, points };
};

const opening = (v: unknown, at: string): Opening => {
  const o = obj(v, at);
  const kind = o.kind === 'door' || o.kind === 'window' ? o.kind : fail(`${at}.kind: 不正です`);
  return {
    id: str(o.id, `${at}.id`),
    kind,
    x: num(o.x, `${at}.x`),
    y: num(o.y, `${at}.y`),
    length: num(o.length, `${at}.length`, 1, 2000),
    rot: rot(o.rot, `${at}.rot`),
  };
};

/** 古いデータや未知の値は plain に寄せる */
const icon = (v: unknown): FurnitureIcon => (FURNITURE_ICONS.includes(v as FurnitureIcon) ? (v as FurnitureIcon) : 'plain');

const furniture = (v: unknown, at: string): Furniture => {
  const o = obj(v, at);
  return {
    id: str(o.id, `${at}.id`),
    icon: icon(o.icon),
    name: str(o.name, `${at}.name`),
    w: num(o.w, `${at}.w`, 1, 2000),
    d: num(o.d, `${at}.d`, 1, 2000),
    x: num(o.x, `${at}.x`),
    y: num(o.y, `${at}.y`),
    rot: rot(o.rot, `${at}.rot`),
    color: color(o.color, `${at}.color`),
  };
};

/** 下絵はラスタ画像の data URL のみ許可（SVG はスクリプトを含み得るので不可） */
export const isAllowedImageDataUrl = (s: string): boolean =>
  /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(s);

const underlay = (v: unknown, at: string): Underlay => {
  const o = obj(v, at);
  const src = typeof o.src === 'string' && isAllowedImageDataUrl(o.src) ? o.src : fail(`${at}.src: 画像形式が不正です`);
  return {
    src,
    pxW: num(o.pxW, `${at}.pxW`, 1, 20000),
    pxH: num(o.pxH, `${at}.pxH`, 1, 20000),
    x: num(o.x, `${at}.x`),
    y: num(o.y, `${at}.y`),
    cmPerPx: num(o.cmPerPx, `${at}.cmPerPx`, 1e-4, 1000),
    opacity: num(o.opacity, `${at}.opacity`, 0, 1),
    visible: bool(o.visible, `${at}.visible`),
  };
};

const catalogItem = (v: unknown, at: string): CatalogItem => {
  const o = obj(v, at);
  return {
    id: str(o.id, `${at}.id`),
    name: str(o.name, `${at}.name`),
    category: str(o.category, `${at}.category`),
    icon: icon(o.icon),
    w: num(o.w, `${at}.w`, 1, 2000),
    d: num(o.d, `${at}.d`, 1, 2000),
    color: color(o.color, `${at}.color`),
  };
};

export function serializeProject(p: Project): string {
  return JSON.stringify({ version: VERSION, plan: p.plan, custom: p.custom });
}

/** 外部から来た JSON を検証して読み込む。不正なら例外。 */
export function parseProject(text: string): Project {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new InvalidProject('JSON として読めません');
  }
  const root = obj(raw, 'root');
  if (root.version !== VERSION) fail('対応していないバージョンです');
  const p = obj(root.plan, 'plan');
  const plan: Plan = {
    rooms: arr(p.rooms, 'rooms').map((r, i) => room(r, `rooms[${i}]`)),
    openings: arr(p.openings, 'openings').map((r, i) => opening(r, `openings[${i}]`)),
    furniture: arr(p.furniture, 'furniture').map((r, i) => furniture(r, `furniture[${i}]`)),
  };
  if (p.underlay !== undefined) plan.underlay = underlay(p.underlay, 'underlay');
  const custom = arr(root.custom ?? [], 'custom').map((c, i) => catalogItem(c, `custom[${i}]`));
  return { plan, custom };
}

export function saveLocal(p: Project): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, serializeProject(p));
    return true;
  } catch {
    return false; // 容量超過など
  }
}

export function loadLocal(): Project | null {
  try {
    const s = localStorage.getItem(STORAGE_KEY);
    return s ? parseProject(s) : null;
  } catch {
    return null;
  }
}
