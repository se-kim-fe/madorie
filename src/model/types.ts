/** 座標はすべて cm。 */
export interface Pt {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Rotation = 0 | 90 | 180 | 270;

export const ROOM_KINDS = ['room', 'ldk', 'wet', 'entrance', 'closet', 'hall', 'balcony'] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

export interface Room {
  id: string;
  name: string;
  kind: RoomKind;
  points: Pt[];
}

export type OpeningKind = 'door' | 'window';

export interface Opening {
  id: string;
  kind: OpeningKind;
  /** 中心 */
  x: number;
  y: number;
  length: number;
  rot: Rotation;
}

export const FURNITURE_ICONS = ['plain', 'bed', 'sofa', 'table', 'chair', 'desk', 'shelf', 'fridge', 'washer', 'tv', 'plant'] as const;
export type FurnitureIcon = (typeof FURNITURE_ICONS)[number];

export interface Furniture {
  id: string;
  icon: FurnitureIcon;
  name: string;
  /** 幅（rot=0 のときの横） */
  w: number;
  /** 奥行（rot=0 のときの縦） */
  d: number;
  /** 中心 */
  x: number;
  y: number;
  rot: Rotation;
  color: string;
}

export interface Underlay {
  src: string;
  /** 画像のピクセルサイズ */
  pxW: number;
  pxH: number;
  /** 画像左上の位置 */
  x: number;
  y: number;
  /** 画像 1px が何 cm か */
  cmPerPx: number;
  opacity: number;
  visible: boolean;
}

export interface Plan {
  rooms: Room[];
  openings: Opening[];
  furniture: Furniture[];
  underlay?: Underlay;
}

export interface CatalogItem {
  id: string;
  name: string;
  category: string;
  icon: FurnitureIcon;
  w: number;
  d: number;
  color: string;
}

export const emptyPlan = (): Plan => ({ rooms: [], openings: [], furniture: [] });
