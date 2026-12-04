import type { CatalogItem, Plan, Pt } from '../model/types';

export type SelType = 'furniture' | 'room' | 'opening';
export type Selection = { type: SelType; id: string } | null;

export type Mode =
  | { type: 'select' }
  | { type: 'draw'; points: Pt[]; cursor: Pt | null }
  | { type: 'calibrate'; points: Pt[]; cursor: Pt | null };

/** x,y = 画面左上に来る世界座標(cm)、scale = 1cm あたりの画面px */
export interface View {
  x: number;
  y: number;
  scale: number;
}

export interface State {
  plan: Plan;
  custom: CatalogItem[];
  sel: Selection;
  mode: Mode;
  view: View;
  snap: number;
  magnet: boolean;
  showDims: boolean;
}
