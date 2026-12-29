# CLAUDE.md — ポケモンチャンピオンズ ダメ計 Webアプリ

**技術スタック**: React + Vite + TypeScript + Tailwind CSS v4 / テストは vitest
**使い方**: 配布はせず、自分用の Claude アーティファクトとして PC・iPad・スマホで開く
**データ**: `src/data/champions.json`（ビルドに同梱。起動時の通信なし）
**計算**: `vendor/smogon-calc`（smogon/damage-calc をビルドして同梱、MIT）
**永続化**: localStorage（`champ_store_v1` など）。アーティファクト版はさらに `claude.use('db')` で端末間同期

このリポジトリは公開なので、個人のパーティや記録などのデータは入れない。

## コマンド

```bash
npm run dev             # http://localhost:5173
npm test                # 計算と同期のテスト
npm run typecheck
npm run build           # ふつうのWebアプリ（dist/）
npm run build:artifact  # 画像も入れた1ファイル（.artifact/dist/index.html）
```

技と持ち物の採用率は `scripts/fetch-usage.mjs` が championsbattledata.com から取り、アーティファクト版だけに入れる。
個人利用と出典表示が条件で再配布は禁止なので、取得したデータ（`.artifact/usage.json`）はコミットしない。

`build:artifact` の画像と採用率の取得はプロキシ環境では `NODE_USE_ENV_PROXY=1` を付ける。

## 主要ファイル

| パス | 内容 |
|---|---|
| `src/engine/damage.ts` | 計算エンジンへの橋渡し（条件・特性・連続技・確定数） |
| `src/engine/damage.test.ts` | ゲーム内の実測値との照合 |
| `src/components/ReversePanel.tsx` / `src/engine/estimate.ts` | 逆算の入力欄 / 残りHPから相手の振り方・持ち物・特性を絞る計算 |
| `src/engine/stats.ts` | 実数値計算（Lv50） |
| `src/components/Calculator.tsx` | ダメ計メイン UI（幅740pxで2列、1000pxで3列） |
| `src/components/PartyPage.tsx` | パーティ・ボックス・相手パーティ |
| `src/components/SpeedOrder.tsx` / `src/engine/speedOrder.ts` | 素早さ: 左に自分、右に相手の6体を速い順に向かい合わせる / その計算 |
| `src/opponent.ts` | 相手が攻撃側のときの仮定（A・C 特化） |
| `src/components/RecordBattle.tsx` / `src/battleDraft.ts` | ダメ計画面からの対戦記録 / 途中の選出 |
| `src/components/HistoryPage.tsx` / `src/components/PickGrid.tsx` | 計算と対戦の履歴（選出はあとから直せる） / 選出のタップ欄 |
| `src/components/BattleStats.tsx` / `src/engine/battleStats.ts` | 履歴の「成績」: パーティごとの勝率・選出率・相手別 / その集計 |
| `src/sync.ts` / `src/syncDocs.ts` | アーティファクト版の端末間同期 / マージの規則 |
| `src/screenshotImport.ts` / `src/engine/import/readScreenshot.ts` | スクショの読み取り / 指示文と答えの検証 |
| `src/selectionReader.ts` / `src/engine/import/selectionScreen.ts` | 選出画面: タイプのアイコンと姿の色で候補を出し、迷う枠だけ Claude に聞く |
| `src/i18n.ts` | 英語→日本語変換 |
| `scripts/generate-champions-data.mjs` | データ生成 |
| `scripts/lib/championsNames.mjs` | メガストーン・フォルムなど日本語名の手入力分 |

## 能力値（チャンピオンズ独自）

- SP は合計66・1か所32まで。個体値はなく、すべて31扱い
- HP = 種族値 + SP + 75、その他 = floor((種族値 + SP + 20) × 性格補正)

## レギュレーションが変わったとき

1. smogon/pokemon-showdown を取得し、データを作り直す
   `node scripts/generate-champions-data.mjs <pokemon-showdown のパス> M-E`
   日本語名が足りないものは `championsNames.mjs` に足す
2. 新しい技・特性・持ち物があれば `vendor/smogon-calc/build.sh` でエンジンも更新する
   （npm の @smogon/calc は更新が遅いので git から作る）
3. `npm test` と `npm run typecheck` のあと `npm run build:artifact` で作り直す

## 実装状況

ダメージ計算・パーティ保存・素早さ比較・対戦記録・端末間同期は完了（レギュレーションM-D）。
アーティファクト版は「スクショから登録」で、選出画面（相手の6体）とチーム画面（自分のパーティ）を
`claude.use('sample')` で読み取る。宣言には `db`・`ui` に加えて `sample: {images: true}` が必要。
古い文字認識の試作（`src/engine/ocr/`）は Webアプリ版だけに残っている。
