declare module 'virtual:embedded-images' {
  // ファイル名 / 英語の持ち物名 → data URI。アーティファクト版以外では空
  const images: { pokemon: Record<string, string>; items: Record<string, string> };
  export default images;
}

declare module 'virtual:move-usage' {
  // ロスター名 → 技の英語名 → 採用率（%）。date は取得日
  const usage: { date: string; moves: Record<string, Record<string, number>> };
  export default usage;
}
