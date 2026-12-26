// ゲーム画面のスクショを Claude に読んでもらうための指示文と、返ってきた答えの検証。
// 名前は必ずアプリのデータと突き合わせ、実数値は計算し直して確かめる（読み間違いをそのまま登録しない）。
import type { ChampionsData, PokemonBuild, RosterEntry, SpAlloc } from '../../types';
import { DEFAULT_IVS, DEFAULT_SP } from '../../types';
import { ABILITY_JA, displayPokemonName, moveJa, TYPE_JA } from '../../i18n';
import { getMegaForms, getPokemonLearnset, getSelectableRoster, defaultAbility } from '../../data';
import { getMegaStoneLabel } from '../../data/megaStones';
import { opponentBuild } from '../../store';
import { getAllItemItems } from '../competitive';
import { computeStats } from '../stats';
import { closestMatch, similarity } from './match';

const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;
const STAT_LABEL = { hp: 'HP', atk: '攻撃', def: '防御', spa: '特攻', spd: '特防', spe: '素早さ' };
const NATURE_KEY: Record<string, string> = {
  atk: 'attack', def: 'defense', spa: 'sp_attack', spd: 'sp_defense', spe: 'speed',
};

export type ImportResult =
  | { kind: 'team'; members: PokemonBuild[]; warnings: string[] }
  // refine = 直前に入れた6体の見直し。変わらない枠は、その間に足した持ち物などを残す
  | { kind: 'opponent'; members: PokemonBuild[]; warnings: string[]; refine?: boolean };

export function buildPrompt(data: ChampionsData): string {
  const names = [...new Set(getSelectableRoster(data.roster).map(r => displayPokemonName(r.name).replace(/\(.*\)$/, '')))];
  return `ゲーム「ポケモンチャンピオンズ」のスクリーンショットを読み取ってください。画像の種類は次のどれかです。
A. 選出画面: 左に自分の6体（名前と持ち物つき）、右に相手の6体（姿・タイプのアイコン・性別だけで、名前の文字はない）。
B. チーム画面の「能力」タブ: 6体の名前・特性・持ち物・技4つ。
C. チーム画面の「ステータス」タブ: 6体の実数値と、その右にSP（0〜32）。名前の横に性格の矢印（赤の上向き=上がる能力、青の下向き=下がる能力）。

説明文は書かず、JSONだけを返してください。
Aの場合は、右側の相手の6体を上から順に:
{"screen":"select","pokemon":[{"name":"カイリュー","types":["ドラゴン","ひこう"],"gender":"♂"}]}
B・Cの場合は、左上、右上、左中、右中、左下、右下の順に、BとCを同じポケモンでまとめて1つにする。写っていない項目は省く:
{"screen":"team","pokemon":[{"name":"ガブリアス","types":["ドラゴン","じめん"],"gender":"♂","ability":"さめはだ","item":"ガブリアスナイトZ","moves":["じしん"],"stats":{"hp":185,"atk":135,"def":115,"spa":132,"spd":105,"spe":169},"sp":{"hp":2,"atk":0,"def":0,"spa":32,"spd":0,"spe":32},"up":"spe","down":"atk"}]}
どれでもない場合: {"screen":"other"}

- 相手のポケモンは、姿とタイプのアイコンの両方に合うものを選ぶ。typesにはアイコンから読んだタイプを書く。
- はっきり分からないポケモンのnameは空文字にする。推測で埋めない。
- 性格の矢印がなければ up と down は省く。

このゲームに出るポケモン: ${names.join('、')}`;
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const list = (v: unknown) => (Array.isArray(v) ? v : []);
const record = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;

// 地域フォームやロトムは、ゲーム内では元のポケモンと同じ名前で表示される
function gameName(entry: RosterEntry): string {
  if (entry.name.endsWith(' Rotom')) return displayPokemonName('Rotom');
  return displayPokemonName(entry.name).replace(/^(アローラ|ガラル|ヒスイ|パルデア) /, '').replace(/\(.*\)$/, '');
}

function sameTypes(entry: RosterEntry, types: string[]): boolean {
  const ja = entry.types.map(t => TYPE_JA[t]);
  return ja.length === types.length && ja.every(t => types.includes(t));
}

// 名前で候補を出し、同じ名前のフォーム違いはタイプと性別で決める
function findSpecies(data: ChampionsData, raw: Record<string, unknown>): { entry: RosterEntry; typesMatch: boolean } | null {
  const name = text(raw.name);
  const types = [...new Set(list(raw.types).map(text).filter(Boolean))];
  const female = /♀|メス|female/i.test(text(raw.gender));
  if (!name) return null;
  let best: { entry: RosterEntry; score: number } | null = null;
  for (const entry of getSelectableRoster(data.roster)) {
    const full = displayPokemonName(entry.name);
    const match = Math.max(similarity(name, full), similarity(name, gameName(entry)));
    if (match < 0.6) continue;
    const gender = full.endsWith('(メス)') ? (female ? 0.1 : -0.1) : full.endsWith('(オス)') ? (female ? -0.1 : 0.1) : 0;
    const score = match + (sameTypes(entry, types) ? 0.3 : 0) + gender;
    if (!best || score > best.score) best = { entry, score };
  }
  return best && { entry: best.entry, typesMatch: types.length === 0 || sameTypes(best.entry, types) };
}

function toMember(data: ChampionsData, raw: Record<string, unknown>, entry: RosterEntry, warn: (m: string) => void): PokemonBuild {
  const build: PokemonBuild = {
    rosterName: entry.name, isMega: false, megaFormName: '', nature: 'Hardy',
    ivs: DEFAULT_IVS, sp: { ...DEFAULT_SP }, item: '', ability: defaultAbility(entry), moves: [],
  };

  const ability = text(raw.ability);
  if (ability) {
    const options = [...new Set(Object.values(entry.abilities))].map(en => ({ ja: ABILITY_JA[en] ?? en, value: en }));
    const hit = closestMatch(ability, options, 0.6);
    if (hit) build.ability = hit.value; else warn(`特性「${ability}」が分かりません`);
  }

  const item = text(raw.item);
  if (item) {
    const megas = getMegaForms(data.baseStats, entry.name);
    const stones = megas.map(m => ({ ja: getMegaStoneLabel(m.name).ja, value: m.name }));
    const stone = closestMatch(item, stones, 0.7);
    const hit = closestMatch(item, getAllItemItems().filter(i => i.value).map(i => ({ ja: i.label, value: i.value })), 0.6);
    if (stone && stone.score >= (hit?.score ?? 0)) {
      build.isMega = true;
      build.megaFormName = stone.value;
      build.item = getMegaStoneLabel(stone.value).en;
      build.ability = Object.values(data.roster.find(r => r.name === stone.value)?.abilities ?? {})[0] ?? build.ability;
    } else if (hit) build.item = hit.value;
    else warn(`持ち物「${item}」が分かりません`);
  }

  const learnset = [...(getPokemonLearnset(data.learnsets, entry.name) ?? [])].map(en => ({ ja: moveJa(en), value: en }));
  for (const move of list(raw.moves).map(text).filter(Boolean).slice(0, 4)) {
    const hit = closestMatch(move, learnset, 0.6);
    if (hit && !build.moves.includes(hit.value)) build.moves.push(hit.value);
    else if (!hit) warn(`技「${move}」が分かりません`);
  }

  readStats(data, raw, entry, build, warn);
  return build;
}

function readStats(data: ChampionsData, raw: Record<string, unknown>, entry: RosterEntry, build: PokemonBuild, warn: (m: string) => void) {
  const sp = record(raw.sp);
  if (Object.keys(sp).length === 0) { warn('SPが写っていません'); return; }
  const next = Object.fromEntries(STATS.map(k => {
    const value = Math.round(Number(sp[k]));
    return [k, value >= 0 && value <= 32 ? value : 0];
  })) as unknown as SpAlloc;
  if (STATS.reduce((sum, k) => sum + next[k], 0) > 66) { warn('SPの合計が66を超えています'); return; }
  build.sp = next;

  const [up, down] = [text(raw.up), text(raw.down)];
  if (up && down) {
    const nature = data.natures.find(n => n.increasedStat === NATURE_KEY[up] && n.decreasedStat === NATURE_KEY[down]);
    if (nature) build.nature = nature.name; else warn('性格が分かりません');
  }

  // 画面の実数値はメガシンカ前のもの
  const base = data.baseStats.find(b => b.name === entry.name);
  const nature = data.natures.find(n => n.name === build.nature);
  if (!base || !nature) return;
  const computed = computeStats(base, DEFAULT_IVS, build.sp, nature);
  const seen = record(raw.stats);
  const wrong = STATS.filter(k => seen[k] !== undefined && Number(seen[k]) !== computed[k]);
  if (wrong.length) warn(`${wrong.map(k => STAT_LABEL[k]).join('・')}が画面の実数値と合いません`);
}

export function opponentResult(names: string[], data: ChampionsData) {
  const members = names.map(name => ({ ...opponentBuild(name), ability: defaultAbility(data.roster.find(r => r.name === name)) }));
  return { kind: 'opponent' as const, members, warnings: [] };
}

// 読み取れる画面でなければ null
export function toImportResult(answer: unknown, data: ChampionsData): ImportResult | null {
  const { screen, pokemon } = record(answer);
  if (screen !== 'team' && screen !== 'select') return null;
  const warnings: string[] = [];
  const members = list(pokemon).slice(0, 6).map((value, i) => {
    const raw = record(value);
    const species = findSpecies(data, raw);
    if (!species) {
      warnings.push(`${i + 1}体目が分かりません`);
      return opponentBuild();
    }
    const { entry, typesMatch } = species;
    const label = displayPokemonName(entry.name);
    if (!typesMatch) warnings.push(`${label}: タイプのアイコンと合いません`);
    return screen === 'team'
      ? toMember(data, raw, entry, m => warnings.push(`${label}: ${m}`))
      : { ...opponentBuild(entry.name), ability: defaultAbility(entry) };
  });
  if (!members.some(m => m.rosterName)) return null;
  return { kind: screen === 'team' ? 'team' : 'opponent', members, warnings };
}
