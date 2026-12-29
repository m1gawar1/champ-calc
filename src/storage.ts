// localStorage の読み書き。使えない環境（埋め込み表示など）でも落ちないようにまとめておく。
export function readLocal(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function writeLocal(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* 保存できなくても動作は続ける */ }
}

export function readLocalJson<T>(key: string): T | null {
  try { return JSON.parse(readLocal(key) ?? 'null') as T | null; } catch { return null; }
}
