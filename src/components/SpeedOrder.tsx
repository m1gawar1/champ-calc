import { useState } from 'react';
import { compareSpeed, SPEED_ABILITIES, type SpeedPresetKey } from '../engine/speed';
import { NO_TWEAK, speedOrder, type Forms, type SpeedOrderOptions, type SpeedRow, type Tweak } from '../engine/speedOrder';
import { abilityJaName, displayPokemonName } from '../i18n';
import { getSpriteUrl } from '../sprites';
import { useTheme } from '../theme';
import type { ChampionsData, PokemonBuild } from '../types';
import { Glass } from './Glass';
import { RankStepper, ToggleChip } from './SpeedControls';

const INITIAL: SpeedOrderOptions = {
  forms: 'both', line: 'fastest', tweaks: {}, tailwind: { my: false, opp: false }, trickRoom: false,
};
const FORMS: [Forms, string][] = [['both', '両方'], ['mega', 'メガ後'], ['base', 'メガ前']];
const LINES: [SpeedPresetKey, string][] = [['fastest', '最速'], ['fast', '準速'], ['neutral', '無振り']];

// ダメ計と行き来しても対戦中の補正が消えないように覚えておく。相手が変わったら補正だけ戻す
let remembered = { battle: '', options: INITIAL };
const remember = (battle: string, options: SpeedOrderOptions) => { remembered = { battle, options }; };

function Segments<T extends string>({ label, items, value, onChange }: {
  label: string; items: [T, string][]; value: T; onChange: (v: T) => void;
}) {
  const t = useTheme();
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ width: 62, flexShrink: 0, fontSize: 12, fontWeight: 600, color: t.textMuted }}>{label}</span>
      <div style={{ flex: 1, display: 'flex', gap: 2, padding: 3, borderRadius: 99, background: t.track }}>
        {items.map(([key, text]) => (
          <button key={key} aria-pressed={value === key} onClick={() => onChange(key)} style={{
            flex: 1, padding: '7px 0', borderRadius: 99, border: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 700,
            background: value === key ? t.tabActiveBg : 'transparent', boxShadow: value === key ? t.tabActiveShadow : 'none',
            color: value === key ? t.text : t.textMuted,
          }}>{text}</button>
        ))}
      </div>
    </div>
  );
}

// 自分と相手の全員を速い順に1列で見る
export function SpeedOrder({ data, my, opp }: { data: ChampionsData; my: (PokemonBuild | null)[]; opp: PokemonBuild[] }) {
  const t = useTheme();
  const battle = [...my, ...opp].map(b => b?.rosterName ?? '').join();
  const [options, setOptions] = useState<SpeedOrderOptions>(() => remembered.battle === battle
    ? remembered.options
    : { ...INITIAL, forms: remembered.options.forms, line: remembered.options.line });
  const [openKey, setOpenKey] = useState<string | null>(null);
  const change = (patch: Partial<SpeedOrderOptions>) => {
    const next = { ...options, ...patch };
    remember(battle, next);
    setOptions(next);
  };

  const rows = speedOrder(data, my, opp, options);
  const open = rows.find(r => r.key === openKey);
  if (rows.length === 0) {
    return <Glass tint={t.glassTint2} radius={8} padding={16}><p style={{ margin: 0, textAlign: 'center', fontSize: 13, color: t.textMuted }}>
      パーティや相手の6体を登録すると、ここに速い順に並びます
    </p></Glass>;
  }

  const tweakOf = (row: SpeedRow) => options.tweaks[row.id] ?? NO_TWEAK;
  const setTweak = (row: SpeedRow, patch: Partial<Tweak>) =>
    change({ tweaks: { ...options.tweaks, [row.id]: { ...tweakOf(row), ...patch } } });
  // 選んだ行から見て、別の側のポケモンに先に動けるか
  const verdict = (row: SpeedRow) => {
    if (!open || row.side === open.side) return null;
    const v = compareSpeed(open.speed, row.speed);
    if (v === 'tie') return '同速';
    return (v === 'faster') !== options.trickRoom ? '先に動ける' : '先に動かれる';
  };
  const notes = (row: SpeedRow) => {
    const tw = tweakOf(row);
    return [
      row.lines.find(l => l.key === (tw.line ?? options.line))?.label,
      row.scarf && 'スカーフ', tw.rank !== 0 && `S${tw.rank > 0 ? '+' : ''}${tw.rank}`, tw.paralyzed && 'まひ',
      tw.ability && row.abilityName && abilityJaName(row.abilityName),
    ].filter(Boolean).join('・');
  };

  return (
    <>
      <Glass tint={t.glassTint2} radius={8} padding={12} style={{ marginBottom: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Segments label="メガシンカ" items={FORMS} value={options.forms} onChange={forms => change({ forms })} />
          <Segments label="相手のS" items={LINES} value={options.line} onChange={line => change({ line })} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <ToggleChip label="自分おいかぜ" active={options.tailwind.my} onClick={() => change({ tailwind: { ...options.tailwind, my: !options.tailwind.my } })} />
            <ToggleChip label="相手おいかぜ" active={options.tailwind.opp} onClick={() => change({ tailwind: { ...options.tailwind, opp: !options.tailwind.opp } })} />
            <ToggleChip label="トリックルーム" active={options.trickRoom} onClick={() => change({ trickRoom: !options.trickRoom })} />
          </div>
        </div>
      </Glass>

      <ol aria-label={options.trickRoom ? '遅い順' : '速い順'} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {rows.map(row => {
          const mine = row.side === 'my';
          const color = mine ? t.accentAtk : t.accentDef;
          const isOpen = row.key === open?.key;
          const tw = tweakOf(row);
          const result = verdict(row);
          const others = row.lines.filter(l => l.key !== 'slowest' && l.key !== (tw.line ?? options.line));
          return (
            <li key={row.key} style={{
              borderRadius: 8, background: t.glassTint, border: `1px solid ${isOpen ? color : t.rim}`, borderLeft: `4px solid ${color}`,
            }}>
              <button aria-expanded={isOpen} onClick={() => setOpenKey(isOpen ? null : row.key)} style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '4px 12px 4px 8px', minHeight: 44,
                background: 'none', border: 0, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', color: t.text,
              }}>
                <span style={{ fontSize: 11, fontWeight: 800, color, flexShrink: 0 }}>{mine ? '自' : '相'}</span>
                <img src={getSpriteUrl(row.formName)} alt="" style={{ width: 34, height: 34, objectFit: 'contain', imageRendering: 'pixelated', flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 14, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{displayPokemonName(row.formName)}</span>
                  {notes(row) && <span style={{ display: 'block', fontSize: 11, color: t.textMuted }}>{notes(row)}</span>}
                </span>
                {result && <span style={{ fontSize: 11, fontWeight: 700, color: t.textMuted, flexShrink: 0 }}>{result}</span>}
                <span style={{ fontSize: 20, fontWeight: 800, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{row.speed}</span>
              </button>
              {isOpen && (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, padding: '4px 12px 12px' }}>
                  {others.length > 0 && row.lines.filter(l => l.key !== 'slowest').map(l => (
                    <ToggleChip key={l.key} label={`${l.label} ${l.speed}`} active={l.key === (tw.line ?? options.line)} onClick={() => setTweak(row, { line: l.key })} />
                  ))}
                  <RankStepper value={tw.rank} onChange={rank => setTweak(row, { rank })} />
                  {!row.isMega && <ToggleChip label="スカーフ" active={row.scarf} onClick={() => setTweak(row, { scarf: !row.scarf })} />}
                  <ToggleChip label="まひ" active={tw.paralyzed} onClick={() => setTweak(row, { paralyzed: !tw.paralyzed })} />
                  {row.abilityName && (
                    <ToggleChip label={`${abilityJaName(row.abilityName)}（${SPEED_ABILITIES[row.abilityName].label}）`}
                      active={tw.ability} onClick={() => setTweak(row, { ability: !tw.ability })} />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p style={{ margin: '10px 2px 0', fontSize: 11, color: t.textMuted }}>行をタップすると、そのポケモンの補正を変えられ、相手より先に動けるかも出ます。</p>
    </>
  );
}
