// 選出画面の右側に並ぶ相手6体を、画素から読み取る（画像の読み込みや描画はしない）。
// 赤いカードの位置を探し、タイプのアイコンの色で候補をしぼり、姿の色の近さで順位を付ける。
import type { RosterEntry } from '../../types';

export interface Pixels { width: number; height: number; data: Uint8ClampedArray }
export interface Rect { x: number; y: number; width: number; height: number }
export interface SelectionSlot { card: Rect; types: string[] }

const TYPE_COLORS: Record<string, [number, number, number]> = {
  Normal: [159, 161, 159], Fire: [230, 40, 41], Water: [41, 128, 239], Electric: [250, 192, 0],
  Grass: [63, 161, 41], Ice: [61, 206, 243], Fighting: [255, 128, 0], Poison: [145, 65, 203],
  Ground: [145, 81, 33], Flying: [129, 185, 239], Psychic: [239, 65, 121], Bug: [145, 161, 25],
  Rock: [175, 169, 129], Ghost: [112, 65, 112], Dragon: [80, 96, 225], Dark: [80, 65, 63],
  Steel: [96, 161, 184], Fairy: [239, 112, 239],
};

// カードの幅・高さに対するアイコンの位置。タイプが1つなら右側だけに出る
const ICONS = { left: 0.719, right: 0.892, y: 0.323, half: 0.06 };
const SPRITE = { left: 0.2, right: 0.6, top: 0.045, bottom: 0.955 };
const CARD_PITCH = 0.425; // カードの間隔 ÷ カードの幅
const SCAN_WIDTH = 900;

const isCard = (r: number, g: number, b: number) => r > 70 && g < 50 && b > 25 && b < 100 && r - b > 30 && b - g > 8;
const isBackdrop = (r: number, g: number, b: number) => r > 55 && g < 55 && r - g > 45 && b - g > 8;
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

// カードの色でつながった範囲のうち、カードの縦横比のもの
function cardBlobs({ width, height, data }: Pixels): Rect[] {
  const step = width / SCAN_WIDTH;
  const rows = Math.floor(height / step);
  const mask = new Uint8Array(SCAN_WIDTH * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = SCAN_WIDTH / 2; x < SCAN_WIDTH; x++) {
      const i = (Math.floor(y * step) * width + Math.floor(x * step)) * 4;
      if (isCard(data[i], data[i + 1], data[i + 2])) mask[y * SCAN_WIDTH + x] = 1;
    }
  }
  const blobs: Rect[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start]) continue;
    let [left, right, top, bottom] = [SCAN_WIDTH, 0, rows, 0];
    const stack = [start];
    mask[start] = 0;
    while (stack.length) {
      const at = stack.pop()!;
      const x = at % SCAN_WIDTH;
      const y = (at - x) / SCAN_WIDTH;
      left = Math.min(left, x); right = Math.max(right, x + 1);
      top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
      for (const next of [x > 0 ? at - 1 : -1, x < SCAN_WIDTH - 1 ? at + 1 : -1, at - SCAN_WIDTH, at + SCAN_WIDTH]) {
        if (next >= 0 && mask[next]) { mask[next] = 0; stack.push(next); }
      }
    }
    const ratio = (right - left) / (bottom - top);
    if (right - left > SCAN_WIDTH * 0.055 && ratio > 2.2 && ratio < 3.1) {
      blobs.push({ x: left * step, y: top * step, width: (right - left) * step, height: (bottom - top) * step });
    }
  }
  return blobs;
}

function iconType({ width, height, data }: Pixels, card: Rect, at: number): string | null {
  const [cx, cy, half] = [card.x + card.width * at, card.y + card.height * ICONS.y, card.width * ICONS.half];
  const votes: Record<string, number> = {};
  let total = 0;
  for (let y = Math.round(cy - half); y < cy + half; y++) {
    for (let x = Math.round(cx - half); x < cx + half; x++) {
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      total++;
      const i = (y * width + x) * 4;
      let best = '';
      let distance = 45;
      for (const [type, color] of Object.entries(TYPE_COLORS)) {
        const d = Math.hypot(data[i] - color[0], data[i + 1] - color[1], data[i + 2] - color[2]);
        if (d < distance) { best = type; distance = d; }
      }
      if (best) votes[best] = (votes[best] ?? 0) + 1;
    }
  }
  const [type, count] = Object.entries(votes).sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  return count > total * 0.15 ? type : null;
}

// カードの左端（絵もアイコンもないところ）が赤いか。並びの外の背景をカードと間違えないため
function hasCard({ width, height, data }: Pixels, card: Rect): boolean {
  let red = 0;
  let total = 0;
  for (let y = Math.round(card.y + card.height * 0.1); y < card.y + card.height * 0.9; y += 2) {
    for (let x = Math.round(card.x + card.width * 0.03); x < card.x + card.width * 0.15; x += 2) {
      total++;
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const i = (y * width + x) * 4;
      if (isBackdrop(data[i], data[i + 1], data[i + 2])) red++;
    }
  }
  return red > total * 0.6;
}

// 選出画面でなければ null。背景の光がカードに重なって一部が見つからなくても、等間隔の並びから補う
export function findOpponentSlots(pixels: Pixels): SelectionSlot[] | null {
  const blobs = cardBlobs(pixels);
  const groups = blobs.map(a => blobs.filter(b =>
    Math.abs(a.x - b.x) < a.width * 0.04 && Math.abs(a.width - b.width) < a.width * 0.04));
  const group = groups.sort((a, b) => b.length - a.length)[0] ?? [];
  if (group.length < 2) return null;

  const [x, width, height] = [median(group.map(b => b.x)), median(group.map(b => b.width)), median(group.map(b => b.height))];
  const ys = group.map(b => b.y).sort((a, b) => a - b);
  const span = ys[ys.length - 1] - ys[0];
  const steps = Math.round(span / (width * CARD_PITCH));
  if (steps < 1 || steps > 5) return null;
  const pitch = span / steps;

  let best: SelectionSlot[] = [];
  let bestCount = 0;
  for (let above = 0; above <= 5 - steps; above++) {
    const slots = Array.from({ length: 6 }, (_, i) => {
      const card = { x, y: ys[0] + (i - above) * pitch, width, height };
      const right = hasCard(pixels, card) ? iconType(pixels, card, ICONS.right) : null;
      const left = right && iconType(pixels, card, ICONS.left);
      return { card, types: [left, right].filter((t): t is string => !!t) };
    });
    const count = slots.filter(s => s.types.length).length;
    if (count > bestCount) { best = slots; bestCount = count; }
  }
  return bestCount >= 4 ? best : null;
}

export function spriteRect(card: Rect): Rect {
  return {
    x: card.x + card.width * SPRITE.left, y: card.y + card.height * SPRITE.top,
    width: card.width * (SPRITE.right - SPRITE.left), height: card.height * (SPRITE.bottom - SPRITE.top),
  };
}

export function candidatesByType(roster: RosterEntry[], types: string[]): RosterEntry[] {
  return roster.filter(r => r.types.length === types.length && r.types.every(t => types.includes(t)));
}

// 色の分布（明るさ6 × 色みの2軸14ずつ）。姿勢や大きさが違う絵どうしでも比べられる
const BINS = [6, 14, 14];
export type ColorProfile = Float64Array;

function toLab(r: number, g: number, b: number): [number, number, number] {
  const [lr, lg, lb] = [r, g, b].map(v => (v / 255 > 0.04045 ? ((v / 255 + 0.055) / 1.055) ** 2.4 : v / 255 / 12.92));
  const [fx, fy, fz] = [
    (0.4124 * lr + 0.3576 * lg + 0.1805 * lb) / 0.9505,
    0.2126 * lr + 0.7152 * lg + 0.0722 * lb,
    (0.0193 * lr + 0.1192 * lg + 0.9505 * lb) / 1.089,
  ].map(v => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function colorProfile({ data }: Pixels): ColorProfile {
  const profile = new Float64Array(BINS[0] * BINS[1] * BINS[2]);
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    if (data[i + 3] < 128 || isBackdrop(r, g, b)) continue;
    const lab = toLab(r, g, b);
    const at = [lab[0] / 25, lab[1] / 18 + 7, lab[2] / 18 + 7];
    // となりの区分にも割り振って、わずかな色の違いで結果が飛ばないようにする
    for (let corner = 0; corner < 8; corner++) {
      let weight = 1;
      let index = 0;
      for (let axis = 0; axis < 3; axis++) {
        const low = Math.floor(at[axis]);
        const upper = (corner >> axis) & 1;
        weight *= upper ? at[axis] - low : 1 - (at[axis] - low);
        index = index * BINS[axis] + Math.min(BINS[axis] - 1, Math.max(0, low + upper));
      }
      profile[index] += weight;
    }
  }
  const total = profile.reduce((a, b) => a + b, 0) || 1;
  return profile.map(v => v / total);
}

export function profileSimilarity(a: ColorProfile, b: ColorProfile): number {
  return a.reduce((sum, v, i) => sum + Math.min(v, b[i]), 0);
}
