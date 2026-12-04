import { rectPolygon } from '../geometry/geometry';
import { newId } from '../model/id';
import type { Room, RoomKind } from '../model/types';

export const LAYOUT_TYPES = ['1R', '1K', '1DK', '1LDK', '2DK', '2LDK', '3LDK'] as const;
export type LayoutType = (typeof LAYOUT_TYPES)[number];

type Cell = [name: string, kind: RoomKind, width: number];
interface Row {
  h: number;
  cells: Cell[];
}

const ENT: RoomKind = 'entrance';
const WET: RoomKind = 'wet';

/** 典型的な間取りを「横一列の帯」の積み重ねで表したもの（単位 cm、各行の幅の合計は同じ） */
const TEMPLATES: Record<LayoutType, Row[]> = {
  '1R': [
    { h: 170, cells: [['玄関', ENT, 100], ['キッチン', 'ldk', 110], ['浴室', WET, 90]] },
    { h: 500, cells: [['洋室', 'room', 300]] },
  ],
  '1K': [
    { h: 170, cells: [['玄関', ENT, 100], ['浴室', WET, 110], ['トイレ', WET, 90]] },
    { h: 180, cells: [['キッチン', 'ldk', 300]] },
    { h: 380, cells: [['洋室', 'room', 300]] },
  ],
  '1DK': [
    { h: 180, cells: [['玄関', ENT, 120], ['浴室', WET, 160], ['洗面・トイレ', WET, 170]] },
    { h: 270, cells: [['DK', 'ldk', 450]] },
    { h: 360, cells: [['洋室', 'room', 360], ['収納', 'closet', 90]] },
  ],
  '1LDK': [
    { h: 180, cells: [['玄関', ENT, 130], ['浴室', WET, 160], ['洗面', WET, 140], ['トイレ', WET, 120]] },
    { h: 360, cells: [['洋室', 'room', 330], ['収納', 'closet', 60], ['廊下', 'hall', 160]] },
    { h: 400, cells: [['LDK', 'ldk', 550]] },
  ],
  '2DK': [
    { h: 180, cells: [['玄関', ENT, 130], ['浴室', WET, 170], ['洗面', WET, 160], ['トイレ', WET, 140]] },
    { h: 330, cells: [['洋室1', 'room', 300], ['洋室2', 'room', 300]] },
    { h: 310, cells: [['DK', 'ldk', 600]] },
  ],
  '2LDK': [
    { h: 180, cells: [['玄関', ENT, 130], ['浴室', WET, 170], ['洗面', WET, 180], ['トイレ', WET, 160]] },
    { h: 340, cells: [['洋室1', 'room', 300], ['洋室2', 'room', 250], ['収納', 'closet', 90]] },
    { h: 420, cells: [['LDK', 'ldk', 640]] },
  ],
  '3LDK': [
    { h: 180, cells: [['玄関', ENT, 140], ['浴室', WET, 180], ['洗面', WET, 180], ['トイレ', WET, 120], ['収納', 'closet', 130]] },
    { h: 340, cells: [['洋室1', 'room', 270], ['洋室2', 'room', 250], ['洋室3', 'room', 230]] },
    { h: 420, cells: [['LDK', 'ldk', 750]] },
  ],
};

const r5 = (v: number) => Math.round(v / 5) * 5;

/** 型と総面積（㎡）から部屋を生成する。壁線は 5cm 単位に丸め、隣接する部屋と共有する。 */
export function generateLayout(type: LayoutType, totalM2: number): Room[] {
  if (!(totalM2 > 0)) throw new Error('面積は 0 より大きい値にしてください');
  const rows = TEMPLATES[type];
  const width = rows[0].cells.reduce((s, c) => s + c[2], 0);
  const height = rows.reduce((s, r) => s + r.h, 0);
  const k = Math.sqrt((totalM2 * 10000) / (width * height));

  const rooms: Room[] = [];
  let yRaw = 0;
  for (const row of rows) {
    const y0 = r5(yRaw * k);
    yRaw += row.h;
    const y1 = r5(yRaw * k);
    let xRaw = 0;
    for (const [name, kind, w] of row.cells) {
      const x0 = r5(xRaw * k);
      xRaw += w;
      const x1 = r5(xRaw * k);
      rooms.push({ id: newId('r'), name, kind, points: rectPolygon({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }) });
    }
  }
  return rooms;
}
