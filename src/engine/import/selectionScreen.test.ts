import { describe, expect, it } from 'vitest';
import { getSelectableRoster, loadData } from '../../data';
import { candidatesByType, colorProfile, findOpponentSlots, profileSimilarity, type Pixels } from './selectionScreen';

type Color = [number, number, number];
const CARD: Color = [122, 24, 60];
const [WATER, FAIRY, GRASS, DARK]: Color[] = [[41, 128, 239], [239, 112, 239], [63, 161, 41], [80, 65, 63]];

function image(width: number, height: number, color: Color = [10, 10, 20]): Pixels {
  const pixels = { width, height, data: new Uint8ClampedArray(width * height * 4) };
  fill(pixels, 0, 0, width, height, color);
  return pixels;
}
function fill({ width, data }: Pixels, x: number, y: number, w: number, h: number, color: Color) {
  for (let row = y; row < y + h; row++) {
    for (let col = x; col < x + w; col++) data.set([...color, 255], (row * width + col) * 4);
  }
}
// 実際の選出画面と同じ配置（横1800の場合）
function screen(icons: Color[][]): Pixels {
  const pixels = image(1800, 829);
  icons.forEach((pair, i) => {
    const y = 98 + i * 97;
    fill(pixels, 1356, y, 228, 88, CARD);
    pair.forEach((color, j) => fill(pixels, pair.length === 2 && j === 0 ? 1503 : 1542, y + 11, 34, 34, color));
  });
  return pixels;
}

describe('選出画面の読み取り', () => {
  const icons = [[WATER, FAIRY], [GRASS], [GRASS, DARK], [WATER], [WATER, FAIRY], [DARK]];
  const types = [['Water', 'Fairy'], ['Grass'], ['Grass', 'Dark'], ['Water'], ['Water', 'Fairy'], ['Dark']];

  it('カードの位置とタイプを読む', () => {
    expect(findOpponentSlots(screen(icons))?.map(s => s.types)).toEqual(types);
  });
  it('背景の光で一部のカードがつながっていても読める', () => {
    const pixels = screen(icons);
    fill(pixels, 1356, 98, 60, 170, CARD);         // 1体目と2体目がつながる
    fill(pixels, 1300, 98, 60, 20, CARD);          // さらに左にはみ出す
    fill(pixels, 1356, 98 + 97 * 6, 400, 88, DARK); // 並びの下に、アイコンと似た色の背景がある
    expect(findOpponentSlots(pixels)?.map(s => s.types)).toEqual(types);
  });
  it('選出画面でなければ null', () => {
    expect(findOpponentSlots(image(1800, 829))).toBeNull();
    expect(findOpponentSlots(image(600, 1200, CARD))).toBeNull();
  });
  it('タイプで候補をしぼる', () => {
    const roster = getSelectableRoster(loadData().roster);
    expect(candidatesByType(roster, ['Rock', 'Poison']).map(r => r.name)).toEqual(['Glimmora']);
    expect(candidatesByType(roster, ['Fairy', 'Water']).map(r => r.name)).toContain('Primarina');
  });
  it('色の近い絵ほど似ていると判定する', () => {
    const blue = colorProfile(image(10, 10, [60, 90, 200]));
    expect(profileSimilarity(blue, colorProfile(image(20, 20, [65, 95, 205]))))
      .toBeGreaterThan(profileSimilarity(blue, colorProfile(image(20, 20, [200, 180, 60]))));
  });
});
