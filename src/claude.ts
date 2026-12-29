// アーティファクトとして開いたときに使える window.claude の型（使う部分だけ）。
// ふつうのWebアプリとして開いたときは window.claude が無い。
export interface DocRef { set(data: object): Promise<void>; delete(): Promise<void> }
export interface Snapshot {
  docs: { id: string; data(): unknown }[];
  metadata: { fromCache: boolean; hasPendingWrites: boolean };
}
export interface Collection {
  doc(id: string): DocRef;
  onSnapshot(next: (s: Snapshot) => void, error: (e: { code: string }) => void): () => void;
}
export interface Sample {
  json(prompt: string, options: { images: Blob[]; cache?: boolean }): Promise<unknown>;
  limits(): Promise<{ images?: { maxCount: number; mediaTypes: string[] } }>;
}
interface Claude {
  use(name: 'db'): Promise<{ collection(path: string): Collection } | null>;
  use(name: 'sample'): Promise<Sample | null>;
}

declare global {
  interface Window { claude?: Claude }
}
