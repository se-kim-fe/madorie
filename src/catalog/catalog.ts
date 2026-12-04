import type { CatalogItem } from '../model/types';

/** 家具の標準寸法（cm）。幅 w × 奥行 d。 */
export const CATALOG: CatalogItem[] = [
  { id: 'bed-s', category: 'ベッド', name: 'シングルベッド', icon: 'bed', w: 97, d: 195, color: '#dbe7f3' },
  { id: 'bed-sd', category: 'ベッド', name: 'セミダブルベッド', icon: 'bed', w: 122, d: 195, color: '#dbe7f3' },
  { id: 'bed-d', category: 'ベッド', name: 'ダブルベッド', icon: 'bed', w: 140, d: 195, color: '#dbe7f3' },
  { id: 'bed-q', category: 'ベッド', name: 'クイーンベッド', icon: 'bed', w: 160, d: 195, color: '#dbe7f3' },
  { id: 'futon', category: 'ベッド', name: '布団（シングル）', icon: 'bed', w: 100, d: 210, color: '#eef2f7' },

  { id: 'sofa-1', category: 'ソファ', name: '1人掛けソファ', icon: 'sofa', w: 80, d: 80, color: '#e4d9c8' },
  { id: 'sofa-2', category: 'ソファ', name: '2人掛けソファ', icon: 'sofa', w: 150, d: 80, color: '#e4d9c8' },
  { id: 'sofa-3', category: 'ソファ', name: '3人掛けソファ', icon: 'sofa', w: 190, d: 85, color: '#e4d9c8' },

  { id: 'dining-2', category: 'テーブル・椅子', name: 'ダイニング（2人）', icon: 'table', w: 75, d: 75, color: '#e8d5b9' },
  { id: 'dining-4', category: 'テーブル・椅子', name: 'ダイニング（4人）', icon: 'table', w: 135, d: 80, color: '#e8d5b9' },
  { id: 'low-table', category: 'テーブル・椅子', name: 'ローテーブル', icon: 'table', w: 100, d: 50, color: '#e8d5b9' },
  { id: 'kotatsu', category: 'テーブル・椅子', name: 'こたつ', icon: 'table', w: 80, d: 80, color: '#e8d5b9' },
  { id: 'chair', category: 'テーブル・椅子', name: 'ダイニングチェア', icon: 'chair', w: 45, d: 50, color: '#d9c3a3' },

  { id: 'desk', category: 'デスク', name: 'デスク', icon: 'desk', w: 120, d: 60, color: '#d8dee6' },
  { id: 'desk-l', category: 'デスク', name: 'ワイドデスク', icon: 'desk', w: 140, d: 70, color: '#d8dee6' },
  { id: 'office-chair', category: 'デスク', name: 'オフィスチェア', icon: 'chair', w: 65, d: 65, color: '#c5ccd6' },

  { id: 'bookshelf', category: '収納', name: '本棚', icon: 'shelf', w: 80, d: 30, color: '#e6dccd' },
  { id: 'chest', category: '収納', name: 'チェスト', icon: 'shelf', w: 80, d: 45, color: '#e6dccd' },
  { id: 'wardrobe', category: '収納', name: 'ワードローブ', icon: 'shelf', w: 90, d: 58, color: '#e6dccd' },
  { id: 'rack', category: '収納', name: 'スチールラック', icon: 'shelf', w: 90, d: 45, color: '#dfe3e8' },

  { id: 'fridge', category: '家電', name: '冷蔵庫（2ドア）', icon: 'fridge', w: 55, d: 60, color: '#eef1f4' },
  { id: 'fridge-l', category: '家電', name: '冷蔵庫（大型）', icon: 'fridge', w: 68, d: 70, color: '#eef1f4' },
  { id: 'washer', category: '家電', name: '洗濯機（縦型）', icon: 'washer', w: 60, d: 60, color: '#eef1f4' },
  { id: 'washer-drum', category: '家電', name: 'ドラム式洗濯機', icon: 'washer', w: 64, d: 72, color: '#eef1f4' },
  { id: 'microwave-rack', category: '家電', name: 'レンジ台', icon: 'shelf', w: 60, d: 45, color: '#e6dccd' },
  { id: 'tv-board', category: '家電', name: 'テレビ台', icon: 'tv', w: 150, d: 40, color: '#d6d0c6' },

  { id: 'dresser', category: 'その他', name: 'ドレッサー', icon: 'desk', w: 80, d: 40, color: '#efe2e2' },
  { id: 'plant', category: 'その他', name: '観葉植物', icon: 'plant', w: 40, d: 40, color: '#d6ead3' },
];
