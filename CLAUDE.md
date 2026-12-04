# madorie

引っ越し用の家具配置シミュレータ。間取りをテンプレ（1R〜3LDK＋面積）か間取り画像のなぞり描きで作り、家具をドラッグで配置して重なり・はみ出しを確認する。サーバーなしの静的 Web アプリ。

## 構成
- `src/geometry/` 当たり判定・面積・吸着（純関数、テストあり）
- `src/templates/` 間取りテンプレ生成（テストあり）
- `src/model/` 型・履歴・家具操作（テストあり）
- `src/storage/` JSON 入出力と検証・localStorage（テストあり）
- `src/render/` SVG 描画
- `src/ui/` パネル・ポインタ／キー操作・入出力
- 仕様: `docs/superpowers/specs/2026-12-04-madorie-design.md`

## コマンド
- `npm run dev` 開発サーバー（http://localhost:5173）
- `npm test` ユニットテスト
- `npm run typecheck` / `npm run build`

## 注意
- 座標はすべて cm。家具の x,y は中心。
- 読み込む JSON は `parseProject` で必ず検証する。下絵はラスタ画像の data URL のみ（SVG 不可）。
- ユーザー入力の文字列は `textContent`（`h()` / `s()` の子要素）でのみ DOM に入れる。`innerHTML` は使わない。
- 本番: Vercel（GitHub の main への push で自動デプロイ）。設定は `vercel.json`（ビルド前にテスト実行、セキュリティヘッダ）。
