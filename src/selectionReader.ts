// 選出画面のスクショから相手の6体を決める。
// タイプのアイコンと姿の色から候補を出し、1体に決まらない枠だけを Claude に見比べてもらう。
import type { ChampionsData } from './types';
import { getSelectableRoster } from './data';
import { displayPokemonName } from './i18n';
import { getSpriteUrl } from './sprites';
import { closestMatch } from './engine/import/match';
import {
  candidatesByType, colorProfile, findOpponentSlots, profileSimilarity, spriteRect, type Pixels, type Rect,
} from './engine/import/selectionScreen';

export interface SelectionRead {
  picks: { name: string; candidates: string[] }[]; // candidates は色の近い順
  question: { prompt: string; image: Blob } | null; // 1体に決まらない枠があるときだけ
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  return { canvas, context: canvas.getContext('2d', { willReadFrequently: true })! };
}

function pixelsOf(source: CanvasImageSource, rect: Rect, width = rect.width, height = rect.height): Pixels {
  const { canvas, context } = canvasOf(width, height);
  context.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

async function loadSprite(name: string): Promise<HTMLImageElement | null> {
  const image = new Image();
  image.src = getSpriteUrl(name);
  return image.decode().then(() => image, () => null);
}

// 選出画面でなければ null
export async function readSelection(file: Blob, data: ChampionsData): Promise<SelectionRead | null> {
  const screenshot = await createImageBitmap(file);
  const slots = findOpponentSlots(pixelsOf(screenshot, { x: 0, y: 0, width: screenshot.width, height: screenshot.height }));
  if (!slots) return null;

  const roster = getSelectableRoster(data.roster);
  const rows = await Promise.all(slots.map(async ({ card, types }) => {
    const crop = spriteRect(card);
    const seen = colorProfile(pixelsOf(screenshot, crop));
    const candidates = await Promise.all(candidatesByType(roster, types).map(async ({ name }) => {
      const sprite = await loadSprite(name);
      const size = sprite && { x: 0, y: 0, width: sprite.naturalWidth, height: sprite.naturalHeight };
      return { name, sprite, score: size ? profileSimilarity(seen, colorProfile(pixelsOf(sprite, size))) : 0 };
    }));
    return { crop, candidates: candidates.sort((a, b) => b.score - a.score) };
  }));

  const picks = rows.map(({ candidates }) => ({ name: candidates[0]?.name ?? '', candidates: candidates.map(c => c.name) }));
  const unsure = rows.map((row, i) => ({ ...row, number: i + 1 })).filter(row => row.candidates.length > 1);
  if (unsure.length === 0) return { picks, question: null };

  // 左にスクショの姿、右に候補の絵を並べた見比べ用の表を作る
  const [rowHeight, cell, first] = [120, 78, 230];
  const columns = Math.max(...unsure.map(r => r.candidates.length));
  const { canvas, context } = canvasOf(first + columns * cell, unsure.length * rowHeight);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = 'bold 18px sans-serif';
  unsure.forEach(({ crop, candidates, number }, row) => {
    const y = row * rowHeight;
    const width = Math.min(180, (crop.width / crop.height) * (rowHeight - 8));
    context.drawImage(screenshot, crop.x, crop.y, crop.width, crop.height, 36, y + 4, width, rowHeight - 8);
    context.fillStyle = '#000000';
    context.fillText(`#${number}`, 4, y + rowHeight / 2);
    candidates.forEach(({ sprite }, i) => {
      const x = first + i * cell;
      if (sprite) context.drawImage(sprite, x, y + 24, cell - 4, cell - 4);
      context.fillText(String(i + 1), x + cell / 2 - 8, y + 18);
    });
  });
  const image = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  return { picks, question: image && { prompt: prompt(unsure), image } };
}

function prompt(rows: { number: number; candidates: { name: string }[] }[]): string {
  const lines = rows.map(({ number, candidates }) =>
    `#${number}: ${candidates.map((c, i) => `${i + 1}=${displayPokemonName(c.name)}`).join('、')}`);
  return `画像は見比べ用の表です。各行の左端（赤い背景）が調べたいポケモン、その右が番号つきの候補の絵です。
行ごとに、左端と同じポケモンを候補から1つ選んでください。絵柄や向きは違うことがあり、色違いのこともあります。体の形と模様で判断してください。

候補:
${lines.join('\n')}

説明文は書かず、行の番号をキー、選んだ候補の名前を値にしたJSONだけを返してください。例: {"1":"カイリュー"}
どれとも違うときは空文字にしてください。`;
}

// Claude の答えを picks に反映する。答えがない・候補にない枠は、色で選んだまま unsure に入れる
export function applyAnswer(picks: SelectionRead['picks'], answer: unknown): { names: string[]; unsure: string[] } {
  const answers = (answer && typeof answer === 'object' ? answer : {}) as Record<string, unknown>;
  const unsure: string[] = [];
  const names = picks.map(({ name, candidates }, i) => {
    if (!name) { unsure.push(`${i + 1}体目が分かりません`); return ''; }
    if (candidates.length === 1) return name;
    const options = candidates.map(value => ({ ja: displayPokemonName(value), value }));
    const said = answers[String(i + 1)];
    const hit = typeof said === 'string' ? closestMatch(said, options, 0.7) : null;
    if (!hit) unsure.push(`${i + 1}体目: ${displayPokemonName(name)}で合っていますか？`);
    return hit?.value ?? name;
  });
  return { names, unsure };
}
