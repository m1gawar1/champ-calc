// スクショを選ぶと Claude が読み取り、パーティや相手パーティに登録する（アーティファクト版だけ）。
// 読み取りは開いている人の Claude の使用量を使う。
import { useEffect, useRef, useState } from 'react';
import type { Sample } from './claude';
import type { ChampionsData } from './types';
import { buildPrompt, opponentResult, toImportResult, type ImportResult } from './engine/import/readScreenshot';
import { applyAnswer, readSelection, type SelectionRead } from './selectionReader';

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

const errorText = (e: unknown) =>
  ERROR_TEXT[(e as { code?: string }).code ?? ''] ?? '読み取りに失敗しました。もう一度試してください。';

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

  // 選出の時間は短いので、まず色で選んだ6体を入れ、Claude の答えが届いたら直す
  async function finishSelection({ picks, question }: SelectionRead) {
    onResult(opponentResult(picks.map(p => p.name), data));
    let answer: unknown = null;
    let problem = '';
    if (question) {
      setMessage({ text: '相手の6体を入れました。似たポケモンを確認しています…', details: [], isError: false });
      try {
        answer = await sample.current!.json(question.prompt, { images: [question.image], cache: false });
      } catch (e) {
        problem = errorText(e);
      }
    }
    const { names, unsure } = applyAnswer(picks, answer);
    if (names.some((name, i) => name !== picks[i].name)) onResult({ ...opponentResult(names, data), refine: true });
    setMessage({ text: '相手の6体を登録しました。', details: problem ? [problem, ...unsure] : unsure, isError: false });
  }

  async function read(files: File[]) {
    if (!sample.current || busy || files.length === 0) return;
    const fail = (text: string) => setMessage({ text, details: [], isError: true });
    if (files.length > 2) { fail('一度に選べるのは2枚までです。'); return; }
    setBusy(true);
    setMessage(null);
    try {
      const selection = files.length === 1 ? await readSelection(files[0], data).catch(() => null) : null;
      if (selection) { await finishSelection(selection); return; }
      const answer = await sample.current.json(buildPrompt(data), { images: files, cache: false });
      const result = toImportResult(answer, data);
      if (!result) { fail('選出画面かチーム画面として読み取れませんでした。'); return; }
      onResult(result);
      setMessage({
        text: result.kind === 'team' ? 'パーティを登録して「使用中」にしました。' : '相手の6体を登録しました。',
        details: result.warnings,
        isError: false,
      });
    } catch (e) {
      fail(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return accept ? { busy, message, accept, read: files => void read(files), dismiss: () => setMessage(null) } : null;
}
