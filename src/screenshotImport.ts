// スクショを選ぶと Claude が読み取り、パーティや相手パーティに登録する（アーティファクト版だけ）。
// 読み取りは開いている人の Claude の使用量を使う。
import { useEffect, useRef, useState } from 'react';
import type { Sample } from './claude';
import type { ChampionsData } from './types';
import { buildPrompt, toImportResult, type ImportResult } from './engine/import/readScreenshot';

export interface ScreenshotImporter {
  busy: boolean;
  message: { text: string; details: string[]; isError: boolean } | null;
  accept: string;
  read(files: File[]): void;
  dismiss(): void;
}

const ERROR_TEXT: Record<string, string> = {
  not_granted: 'Claudeの利用が許可されていません。ページを開き直して許可してください。',
  rate_limited: '使用量の上限か、続けて読み取りすぎです。少し待ってからもう一度試してください。',
  image_rejected: 'この画像は読み込めません。スクショをそのまま選んでください。',
  session_expired: 'ログインが切れています。ページを開き直してください。',
};

// 選出画面の相手は小さく写るので、横長の画像1枚だけのときは右側の拡大も一緒に送る
async function withCloseup(files: File[]): Promise<Blob[]> {
  if (files.length !== 1) return files;
  try {
    const image = await createImageBitmap(files[0]);
    const { width, height } = image;
    if (width < height * 1.3) return files;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * 0.35);
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(image, canvas.width - width, 0);
    const closeup = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    return closeup ? [files[0], closeup] : files;
  } catch {
    return files;
  }
}

export function useScreenshotImport(data: ChampionsData, onResult: (result: ImportResult) => void): ScreenshotImporter | null {
  const sample = useRef<Sample | null>(null);
  const [accept, setAccept] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<ScreenshotImporter['message']>(null);

  useEffect(() => {
    let closed = false;
    void (async () => {
      const fn = await window.claude?.use('sample');
      const images = (await fn?.limits())?.images;
      if (closed || !fn || !images) return;
      sample.current = fn;
      setAccept(images.mediaTypes.join(','));
    })().catch(() => { /* 使えない環境ではボタンを出さない */ });
    return () => { closed = true; };
  }, []);

  async function read(files: File[]) {
    if (!sample.current || busy || files.length === 0) return;
    const fail = (text: string) => setMessage({ text, details: [], isError: true });
    if (files.length > 2) { fail('一度に選べるのは2枚までです。'); return; }
    setBusy(true);
    setMessage(null);
    try {
      const answer = await sample.current.json(buildPrompt(data), { images: await withCloseup(files), cache: false });
      const result = toImportResult(answer, data);
      if (!result) { fail('選出画面かチーム画面として読み取れませんでした。'); return; }
      onResult(result);
      setMessage({
        text: result.kind === 'team' ? 'パーティを登録して「使用中」にしました。' : '相手の6体を登録しました。',
        details: result.warnings,
        isError: false,
      });
    } catch (e) {
      fail(ERROR_TEXT[(e as { code?: string }).code ?? ''] ?? '読み取りに失敗しました。もう一度試してください。');
    } finally {
      setBusy(false);
    }
  }

  return accept ? { busy, message, accept, read: files => void read(files), dismiss: () => setMessage(null) } : null;
}
