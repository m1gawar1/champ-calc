import { useState } from 'react';
import { compareSpeed, SPEED_ABILITIES, type SpeedPresetKey, type SpeedVerdict } from '../engine/speed';
import { NO_TWEAK, speedOrder, type Side, type SpeedOrderOptions, type SpeedRow, type Tweak } from '../engine/speedOrder';
import { abilityJaName, displayPokemonName } from '../i18n';
import { getSpriteUrl } from '../sprites';
import { useTheme, useThemeName } from '../theme';
import type { ChampionsData, PokemonBuild } from '../types';
import { Glass } from './Glass';
import { RankStepper, ToggleChip } from './SpeedControls';
import { verdictBg, verdictColor } from './verdictColors';

const INITIAL: SpeedOrderOptions = {
  mega: true, line: 'fastest', tweaks: {}, tailwind: { my: false, opp: false }, trickRoom: false,
};
const LINES: [SpeedPresetKey, string][] = [['fastest', '最速'], ['fast', '準速'], ['neutral', '無振り']];
const SIDES: [Side, string][] = [['my', '自分'], ['opp', '相手']];
const VERDICT: Record<SpeedVerdict, string> = { faster: '抜ける', tie: '同速', slower: '抜かれる' };
const TILE = 84;

// ダメ計と行き来しても対戦中の補正が消えないように覚えておく。相手が変わったら1体ごとの設定だけ戻す
let remembered = { battle: '', options: INITIAL };
const remember = (battle: string, options: SpeedOrderOptions) => { remembered = { battle, options }; };

const pokemonName = (row: SpeedRow) => displayPokemonName(row.rosterName).replace('(えいえん)', '');
// 「メガ」「メガZ」「メガ前」など
const formLabel = (row: SpeedRow, form: string) => form === row.rosterName
  ? 'メガ前' : `メガ${form.replace(`Mega ${row.rosterName}`, '').trim() || (row.forms.length > 2 ? '' : '後')}`;

function Segments<T extends string>({ label, items, value, onChange }: {
  label: string; items: [T, string][]; value: T; onChange: (v: T) => void;
}) {
  const t = useTheme();
  return (
    <div role="group" aria-label={label} style={{ flex: items.length, display: 'flex', gap: 2, padding: 3, borderRadius: 99, background: t.track }}>
      {items.map(([key, text]) => (
        <button key={key} aria-pressed={value === key} onClick={() => onChange(key)} style={{
          flex: 1, padding: '7px 0', borderRadius: 99, border: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap',
          background: value === key ? t.tabActiveBg : 'transparent', boxShadow: value === key ? t.tabActiveShadow : 'none',
          color: value === key ? t.text : t.textMuted,
        }}>{text}</button>
      ))}
    </div>
  );
}

// 四角の横に置く選択肢。全部見えていて、1回で選べる
function TileButtons<T extends string>({ label, items, value, vertical, onChange }: {
  label: string; items: [T, string][]; value: T; vertical?: boolean; onChange: (v: T) => void;
}) {
  const t = useTheme();
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', flexDirection: vertical ? 'column' : 'row', gap: 2 }}>
      {items.map(([key, text]) => {
        const on = key === value;
        return (
          <button key={key} aria-pressed={on} onClick={() => onChange(key)} style={{
            flex: vertical ? 'none' : 1, minWidth: 0, minHeight: 33, padding: 0, borderRadius: 7, cursor: 'pointer',
            fontFamily: 'inherit', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap',
            border: `1px solid ${on ? t.accentAtk : t.rim}`, background: on ? t.tabActiveBg : t.glassTint, color: on ? t.text : t.textMuted,
          }}>{text}</button>
        );
      })}
    </div>
  );
}

// 左に自分、右に相手の6体を真四角の枠で縦に並べ、横のボタンで1体ずつ条件を変える
export function SpeedOrder({ data, my, opp }: { data: ChampionsData; my: (PokemonBuild | null)[]; opp: PokemonBuild[] }) {
  const t = useTheme();
  const isDark = useThemeName() === 'dark';
  const battle = [...my, ...opp].map(b => b?.rosterName ?? '').join();
  const [options, setOptions] = useState<SpeedOrderOptions>(() => remembered.battle === battle
    ? remembered.options
    : { ...INITIAL, mega: remembered.options.mega, line: remembered.options.line });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const change = (patch: Partial<SpeedOrderOptions>) => {
    const next = { ...options, ...patch };
    remember(battle, next);
    setOptions(next);
  };
  // 全員をまとめて変えたら、1体ごとに変えてあった分もそろえる
  const changeAll = (key: 'form' | 'line', patch: Partial<SpeedOrderOptions>) => change({
    ...patch, tweaks: Object.fromEntries(Object.entries(options.tweaks).map(([id, tw]) => [id, { ...tw, [key]: undefined }])),
  });
  const tweakOf = (row: SpeedRow) => options.tweaks[row.id] ?? NO_TWEAK;
  const setTweak = (row: SpeedRow, patch: Partial<Tweak>) =>
    change({ tweaks: { ...options.tweaks, [row.id]: { ...tweakOf(row), ...patch } } });

  const rows = { my: speedOrder(data, 'my', my, options), opp: speedOrder(data, 'opp', opp, options) };
  const selected = [...rows.my, ...rows.opp].find(r => r.id === selectedId);

  // 選んだポケモンと、反対側のポケモンの比較。いつも自分から見た言い方にする
  const verdict = (row: SpeedRow): SpeedVerdict | null => {
    if (!selected || row.side === selected.side) return null;
    const [mine, theirs] = selected.side === 'my' ? [selected, row] : [row, selected];
    return options.trickRoom ? compareSpeed(theirs.speed, mine.speed) : compareSpeed(mine.speed, theirs.speed);
  };
  // ボタンに出ていない補正
  const notes = (row: SpeedRow) => {
    const tw = tweakOf(row);
    return [
      row.scarf && 'スカーフ', tw.rank !== 0 && `S${tw.rank > 0 ? '+' : ''}${tw.rank}`, tw.paralyzed && 'まひ',
      tw.ability && row.abilityName && abilityJaName(row.abilityName),
    ].filter(Boolean).join(' ');
  };

  return (
    <>
      <Glass tint={t.glassTint2} radius={8} padding={10} style={{ marginBottom: 8 }}>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          <Segments label="全員のメガシンカ" items={[['mega', 'メガ後'], ['base', 'メガ前']]} value={options.mega ? 'mega' : 'base'}
            onChange={v => changeAll('form', { mega: v === 'mega' })} />
          <Segments label="相手全員の素早さ" items={LINES} value={options.line} onChange={line => changeAll('line', { line })} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <ToggleChip label="自分おいかぜ" active={options.tailwind.my} onClick={() => change({ tailwind: { ...options.tailwind, my: !options.tailwind.my } })} />
          <ToggleChip label="相手おいかぜ" active={options.tailwind.opp} onClick={() => change({ tailwind: { ...options.tailwind, opp: !options.tailwind.opp } })} />
          <ToggleChip label="トリックルーム" active={options.trickRoom} onClick={() => change({ trickRoom: !options.trickRoom })} />
        </div>
      </Glass>

      {/* 選んでいなくても高さを取っておき、選んだときに下の枠が動かないようにする */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, minHeight: 36, margin: '0 2px 8px' }}>
        {selected ? (
          <>
            <span style={{ fontSize: 13, fontWeight: 800, color: selected.side === 'my' ? t.accentAtk : t.accentDef }}>{pokemonName(selected)}</span>
            <RankStepper value={tweakOf(selected).rank} onChange={rank => setTweak(selected, { rank })} />
            {selected.formName === selected.rosterName && (
              <ToggleChip label="スカーフ" active={selected.scarf} onClick={() => setTweak(selected, { scarf: !selected.scarf })} />
            )}
            <ToggleChip label="まひ" active={tweakOf(selected).paralyzed} onClick={() => setTweak(selected, { paralyzed: !tweakOf(selected).paralyzed })} />
            {selected.abilityName && (
              <ToggleChip label={`${abilityJaName(selected.abilityName)}（${SPEED_ABILITIES[selected.abilityName].label}）`}
                active={tweakOf(selected).ability} onClick={() => setTweak(selected, { ability: !tweakOf(selected).ability })} />
            )}
          </>
        ) : (
          <span style={{ fontSize: 12, color: t.textMuted }}>四角をタップすると、反対側の6匹を抜けるかが出ます。</span>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '130px minmax(0, 1fr)', gap: 8, maxWidth: 420 }}>
        {SIDES.map(([side, title]) => {
          const color = side === 'my' ? t.accentAtk : t.accentDef;
          return (
            <section key={side} aria-label={title}>
              <h2 style={{ margin: '0 0 4px 2px', fontSize: 13, fontWeight: 800, color }}>{title}</h2>
              {rows[side].length === 0 && <p style={{ margin: '0 2px', fontSize: 12, color: t.textMuted }}>まだ登録されていません</p>}
              <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {rows[side].map(row => {
                  const v = verdict(row);
                  const isSelected = row === selected;
                  return (
                    <li key={row.id} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <button aria-pressed={isSelected} aria-label={`${pokemonName(row)} ${row.speed}`} onClick={() => setSelectedId(isSelected ? null : row.id)} style={{
                        width: TILE, height: TILE, flexShrink: 0, padding: 2, borderRadius: 10, cursor: 'pointer', fontFamily: 'inherit', color: t.text,
                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                        border: `2px solid ${isSelected ? color : v ? verdictColor(v, isDark) : t.rim}`,
                        background: v ? `linear-gradient(${verdictBg(v, isDark)}, ${verdictBg(v, isDark)}), ${t.glassTint}` : t.glassTint,
                      }}>
                        <img src={getSpriteUrl(row.formName)} alt="" style={{ width: 40, height: 34, objectFit: 'contain', imageRendering: 'pixelated' }} />
                        <span style={{ maxWidth: '100%', fontSize: 11, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pokemonName(row)}</span>
                        <span style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{row.speed}</span>
                      </button>
                      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {(v || notes(row)) && (
                          <span style={{ fontSize: 11, lineHeight: '14px', color: t.textMuted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {v && <b style={{ fontSize: 12, color: verdictColor(v, isDark) }}>{VERDICT[v]} </b>}{notes(row)}
                          </span>
                        )}
                        {row.forms.length > 1 && (
                          <TileButtons label={`${pokemonName(row)}の姿`} vertical={side === 'my'} value={row.formName}
                            items={row.forms.map((form): [string, string] => [form, formLabel(row, form)])} onChange={form => setTweak(row, { form })} />
                        )}
                        {row.line && (
                          <TileButtons label={`${pokemonName(row)}の素早さ`} value={row.line} items={LINES} onChange={line => setTweak(row, { line })} />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
    </>
  );
}
