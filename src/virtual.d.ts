declare module 'virtual:embedded-images' {
  // ファイル名 / 英語の持ち物名 → data URI。アーティファクト版以外では空
  const images: { pokemon: Record<string, string>; items: Record<string, string> };
  export default images;
}
