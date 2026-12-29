declare module 'virtual:embedded-images' {
  // ファイル名 / 英語の持ち物名 → data URI。アーティファクト版以外では空
  const images: { pokemon: Record<string, string>; items: Record<string, string> };
  export default images;
}

declare module 'virtual:usage' {
  // ロスター名 → 技・持ち物の英語名 → 採用率（%）。date はデータの日付
  type Rates = Record<string, number>;
  const usage: { date: string; pokemon: Record<string, { moves: Rates; items: Rates }> };
  export default usage;
}
