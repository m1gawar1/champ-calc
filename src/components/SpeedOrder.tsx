import { useState } from 'react';
import { compareSpeed, SPEED_ABILITIES, type SpeedPresetKey, type SpeedVerdict } from '../engine/speed';
import { groupByPokemon, NO_TWEAK, speedOrder, type Forms, type SpeedOrderOptions, type Side, type SpeedRow, type Tweak } from '../engine/speedOrder';
import { abilityJaName, displayPokemonName } from '../i18n';
import { getSpriteUrl } from '../sprites';
import { useTheme, useThemeName } from '../theme';
import type { ChampionsData, PokemonBuild } from '../types';
import { Glass } from './Glass';
import { RankStepper, ToggleChip } from './SpeedControls';
import { verdictBg, verdictColor } from './verdictColors';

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

// 「メガ」「メガZ」「メガX」など
const formLabel = (row: SpeedRow) => row.isMega ? `メガ${row.formName.replace(`Mega ${row.rosterName}`, '').trim()}` : 'メガ前';

// 選んだポケモンの補正
function Controls({ row, tweak, line, onChange }: {
  row: SpeedRow; tweak: Tweak; line: SpeedPresetKey; onChange: (patch: Partial<Tweak>) => void;
}) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, padding: '8px 0 4px' }}>
      {row.lines.filter(l => l.key !== 'slowest').map(l => (
        <ToggleChip key={l.key} label={`${l.label} ${l.speed}`} active={l.key === (tweak.line ?? line)} onClick={() => onChange({ line: l.key })} />
      ))}
      <RankStepper value={tweak.rank} onChange={rank => onChange({ rank })} />
      {!row.isMega && <ToggleChip label="スカーフ" active={row.scarf} onClick={() => onChange({ scarf: !row.scarf })} />}
      <ToggleChip label="まひ" active={tweak.paralyzed} onClick={() => onChange({ paralyzed: !tweak.paralyzed })} />
      {row.abilityName && (
        <ToggleChip label={`${abilityJaName(row.abilityName)}（${SPEED_ABILITIES[row.abilityName].label}）`}
          active={tweak.ability} onClick={() => onChange({ ability: !tweak.ability })} />
      )}
    </div>
  );
}

const VERDICT: Record<SpeedVerdict, string> = { faster: '抜ける', tie: '同速', slower: '抜かれる' };

// 左に自分、右に相手の6体を、それぞれ速い順に並べて見比べる
export function SpeedOrder({ data, my, opp }: { data: ChampionsData; my: (PokemonBuild | null)[]; opp: PokemonBuild[] }) {
  const t = useTheme();
  const isDark = useThemeName() === 'dark';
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
  // 選んだ姿と、反対側のポケモンの比較。いつも自分から見た言い方にする
  const verdict = (row: SpeedRow): SpeedVerdict | null => {
    if (!open || row.side === open.side) return null;
    const [mine, theirs] = open.side === 'my' ? [open, row] : [row, open];
    return options.trickRoom ? compareSpeed(theirs.speed, mine.speed) : compareSpeed(mine.speed, theirs.speed);
  };
  const notes = (row: SpeedRow) => {
    const tw = tweakOf(row);
    return [
      tw.line !== options.line && row.lines.find(l => l.key === tw.line)?.label,
      tw.rank !== 0 && `S${tw.rank > 0 ? '+' : ''}${tw.rank}`, tw.paralyzed && 'まひ',
      tw.ability && row.abilityName && abilityJaName(row.abilityName),
    ].filter(Boolean).join('・');
  };

  // 1つの姿しか出さないときは、画像・名前・数字を1行にまとめる
  const portrait = (row: SpeedRow) => {
    const single = rows.filter(r => r.id === row.id).length === 1;
    const sub = [single && row.isMega && formLabel(row), single && row.scarf && 'スカーフ', notes(row)].filter(Boolean).join('・');
    return (
      <>
        <img src={getSpriteUrl(row.formName)} alt="" style={{ width: 28, height: 32, objectFit: 'contain', imageRendering: 'pixelated', flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: t.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {displayPokemonName(row.rosterName).replace('(えいえん)', '')}
          </span>
          {sub && <span style={{ display: 'block', fontSize: 11, color: t.textMuted }}>{sub}</span>}
        </span>
      </>
    );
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

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, alignItems: 'start' }}>
        {(['my', 'opp'] as Side[]).map(side => {
          const color = side === 'my' ? t.accentAtk : t.accentDef;
          const groups = groupByPokemon(rows, side);
          return (
            <section key={side} aria-label={side === 'my' ? '自分' : '相手'}>
              <h2 style={{ margin: '0 0 6px 2px', fontSize: 13, fontWeight: 800, color }}>{side === 'my' ? '自分' : '相手'}</h2>
              {groups.length === 0 && <p style={{ margin: '0 2px', fontSize: 12, color: t.textMuted }}>{side === 'my' ? 'パーティが未登録です' : '相手が未登録です'}</p>}
              <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {groups.map(forms => {
                  const selected = forms.find(r => r.key === open?.key);
                  return (
                    <li key={forms[0].id} style={{
                      borderRadius: 8, background: t.glassTint, border: `1px solid ${selected ? color : t.rim}`, borderLeft: `4px solid ${color}`, padding: '6px 6px 6px 8px',
                    }}>
                      {forms.length > 1 && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{portrait(forms[0])}</div>
                      )}
                      {forms.map(row => {
                        const v = verdict(row);
                        const isOpen = row === selected;
                        const alone = forms.length === 1;
                        return (
                          <button key={row.key} aria-pressed={isOpen} aria-label={`${displayPokemonName(row.formName)} ${row.speed}`}
                            onClick={() => setOpenKey(isOpen ? null : row.key)} style={{
                              width: '100%', display: 'flex', alignItems: 'center', gap: 4, minHeight: alone ? 40 : 34, marginTop: alone ? 0 : 3,
                              padding: alone ? '2px 2px 2px 0' : '2px 8px', borderRadius: 6,
                              border: `1px solid ${isOpen && !alone ? color : 'transparent'}`,
                              background: v ? verdictBg(v, isDark) : alone ? 'none' : t.glassChip,
                              cursor: 'pointer', fontFamily: 'inherit', color: t.text, textAlign: 'left',
                            }}>
                            {alone ? portrait(row) : (
                              <span style={{ flex: 1, minWidth: 0, fontSize: 11, fontWeight: 600, color: t.textMuted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {formLabel(row)}{row.scarf && ' スカーフ'}
                              </span>
                            )}
                            <span style={{ display: 'flex', flexDirection: alone ? 'column' : 'row', alignItems: alone ? 'flex-end' : 'center', gap: alone ? 0 : 4, flexShrink: 0 }}>
                              {v && <span style={{ fontSize: 11, fontWeight: 700, color: verdictColor(v, isDark), whiteSpace: 'nowrap' }}>{VERDICT[v]}</span>}
                              <span style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>{row.speed}</span>
                            </span>
                          </button>
                        );
                      })}
                      {selected && <Controls row={selected} tweak={tweakOf(selected)} line={options.line} onChange={patch => setTweak(selected, patch)} />}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
      <p style={{ margin: '10px 2px 0', fontSize: 11, color: t.textMuted }}>数字をタップすると、反対側の全員を抜けるかどうかが色で出ます。ランクやスカーフもそこで変えられます。</p>
    </>
  );
}
