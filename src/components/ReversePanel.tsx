import { useMemo, useState, type CSSProperties } from 'react';
import { resolveItem } from '../engine/competitive';
import { resolveSide } from '../engine/damage';
import { estimate, estimatedStat, type Candidate, type Fit, type Observation } from '../engine/estimate';
import { VARIABLE_POWER_MOVES } from '../engine/moveFlags';
import { abilityJaName, displayPokemonName, moveJa } from '../i18n';
import { useTheme } from '../theme';
import type { BattleConditions, ChampionsData, PokemonBuild } from '../types';
import { itemRates, moveUsage } from '../usage';
import { Glass } from './Glass';
import { ToggleChip } from './SpeedControls';

export type OpponentGuess = Pick<PokemonBuild, 'sp' | 'statMult' | 'item' | 'ability'>;
const guessOf = ({ sp, statMult, item, ability }: PokemonBuild): OpponentGuess => ({ sp, statMult, item, ability });

interface Props {
  data: ChampionsData; attacker: PokemonBuild; defender: PokemonBuild; moves: string[]; cond: BattleConditions;
  received: boolean;                        // true=相手の攻撃を受けた
  onDirection: (received: boolean) => void;
  onCond: (cond: BattleConditions) => void;
  onGuess: (guess: OpponentGuess) => void;  // 相手の型として、このあとの計算に使う
}

// 逆算: 攻撃の直後に残りHPを入れると、相手の振り方と持ち物の候補を言葉で出す
export function ReversePanel(props: Props) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const { received, attacker, defender } = props;
  const direction = (value: boolean, text: string) => {
    const on = open && received === value;
    const color = value ? t.accentDef : t.accentAtk;
    return (
      <button aria-expanded={on} onClick={() => { setOpen(!on); if (received !== value) props.onDirection(value); }} style={{
        flex: 1, minHeight: 44, borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, color: t.text,
        border: `${on ? 2 : 1}px solid ${on ? color : t.rim}`, background: on ? t.tabActiveBg : t.glassChip,
      }}>{text}</button>
    );
  };
  return (
    <Glass tint={t.glassTint2} radius={8} padding={12} style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: t.text, marginBottom: 8 }}>逆算で相手の型をしぼる</div>
      <div style={{ display: 'flex', gap: 8 }}>
        {direction(true, '受けた')}
        {direction(false, '与えた')}
      </div>
      {open && (attacker.rosterName && defender.rosterName
        ? <Form key={`${received}|${attacker.rosterName}|${defender.rosterName}`} {...props} />
        : <p style={{ margin: '10px 0 0', fontSize: 13, color: t.textMuted }}>上の「自」と「相」から1匹ずつ選んでください。</p>)}
    </Glass>
  );
}

function Form({ data, attacker, defender, moves, cond, received, onCond, onGuess }: Props) {
  const t = useTheme();
  const opponent = received ? attacker : defender;
  const maxHp = received ? resolveSide(data, defender)?.stats.hp ?? 0 : 100;
  const isAttack = (name: string) => data.moves.some(m => m.name === name && m.category !== 'Status');
  const slots = moves.filter(isAttack);
  const [chosen, setChosen] = useState('');
  const moveName = chosen || slots[0] || '';
  const [before, setBefore] = useState(String(maxHp));
  const [after, setAfter] = useState('');
  const [power, setPower] = useState<number | null>(null);
  const [hits, setHits] = useState<number | null>(null);
  const [undo, setUndo] = useState<OpponentGuess | null>(null);

  const others = useMemo(() => {
    const learned = new Set(data.learnsets[attacker.rosterName]?.moves.map(m => m.name));
    return data.moves.filter(m => m.category !== 'Status' && learned.has(m.name))
      .sort((a, b) => (moveUsage(attacker.rosterName, b.name) ?? 0) - (moveUsage(attacker.rosterName, a.name) ?? 0));
  }, [data, attacker.rosterName]);

  const baseMove = data.moves.find(m => m.name === moveName);
  const powers = VARIABLE_POWER_MOVES[moveName];
  const multihit = baseMove?.multihit && baseMove.multihit[0] !== baseMove.multihit[1] ? baseMove.multihit : null;
  const [from, to] = [Number(before), Number(after)];
  const ready = before !== '' && after !== '' && from > to && to >= 0 && from <= maxHp;

  const result = useMemo(() => {
    if (!baseMove || !ready) return null;
    const observation: Observation = { unit: received ? 'hp' : 'pct', before: from, after: to };
    return estimate({
      data, attacker, defender, observation, target: received ? 'attacker' : 'defender',
      move: powers ? { ...baseMove, power: power ?? powers.default } : baseMove,
      // HPが減っていれば、マルチスケイルなどは働かない
      cond: { ...cond, defAtFullHp: from >= maxHp },
      itemRates: itemRates(opponent.rosterName), hits: multihit ? hits ?? Math.min(3, multihit[1]) : undefined,
    });
  }, [data, attacker, defender, cond, baseMove, ready, received, from, to, maxHp, powers, power, multihit, hits, opponent.rosterName]);

  const pick = (name: string) => { setChosen(name); setPower(null); setHits(null); };
  const chip = (on: boolean): CSSProperties => ({
    minHeight: 38, padding: '0 12px', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 700,
    border: `1px solid ${on ? t.accentAtk : t.rim}`, background: on ? t.tabActiveBg : t.glassTint, color: t.text,
  });
  const input: CSSProperties = {
    width: 84, minHeight: 44, boxSizing: 'border-box', borderRadius: 8, border: `1px solid ${t.rim}`, background: t.inputBg, color: t.text,
    // 16px 未満だと iPhone で入力時に画面が拡大される
    fontFamily: 'inherit', fontSize: 20, fontWeight: 700, textAlign: 'center',
  };
  const digits = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => set(e.target.value.replace(/[^0-9]/g, '').slice(0, 3));
  const unit = received ? '' : '%';

  const applies = (c: Candidate, f: Fit) => Object.entries(f.sp).every(([k, v]) => opponent.sp[k as keyof typeof f.sp] === v)
    && opponent.statMult?.[f.stat] === f.mult && (!c.item || opponent.item === c.item) && (!c.ability || opponent.ability === c.ability);
  const apply = (c: Candidate, f: Fit) => {
    setUndo(undo ?? guessOf(opponent));
    onGuess({
      sp: { ...opponent.sp, ...f.sp }, statMult: { ...opponent.statMult, [f.stat]: f.mult },
      item: c.item || opponent.item, ability: c.ability || opponent.ability,
    });
  };
  const title = (c: Candidate) => [
    c.ability && abilityJaName(c.ability),
    c.item ? resolveItem(c.item).label : '持ち物の影響なし',
  ].filter(Boolean).join('＋') + (c.rate === null ? '' : `（採用率${Math.round(c.rate)}%）`);

  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ fontSize: 13, color: t.textMuted, marginBottom: 6 }}>
        {displayPokemonName(attacker.rosterName)}の技
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {slots.map(m => <button key={m} aria-pressed={m === moveName} onClick={() => pick(m)} style={chip(m === moveName)}>{moveJa(m)}</button>)}
        <select aria-label="ほかの技" value={slots.includes(moveName) ? '' : moveName} onChange={e => pick(e.target.value)}
          style={{ ...chip(!!moveName && !slots.includes(moveName)), maxWidth: 120 }}>
          <option value="">ほかの技…</option>
          {others.filter(m => !slots.includes(m.name)).map(m => <option key={m.name} value={m.name}>{moveJa(m.name)}</option>)}
        </select>
      </div>

      <div style={{ fontSize: 13, color: t.textMuted, margin: '12px 0 6px' }}>
        {displayPokemonName(defender.rosterName)}の残りHP{received ? '' : '（%）'}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, color: t.text }}>
        <input aria-label="攻撃を受ける前のHP" inputMode="numeric" value={before} onChange={digits(setBefore)} onFocus={e => e.target.select()} style={input} />
        <span aria-hidden="true">{unit} →</span>
        <input aria-label="攻撃を受けた後のHP" inputMode="numeric" placeholder="後" value={after} onChange={digits(setAfter)} onFocus={e => e.target.select()}
          style={{ ...input, borderColor: t.accentAtk, borderWidth: 2 }} />
        {unit && <span aria-hidden="true">{unit}</span>}
        <ToggleChip label="急所" active={cond.isCrit} onClick={() => onCond({ ...cond, isCrit: !cond.isCrit })} />
        {powers && (
          <select aria-label="技の威力" value={power ?? powers.default} onChange={e => setPower(Number(e.target.value))} style={chip(false)}>
            {Array.from({ length: (powers.max - powers.min) / powers.step + 1 }, (_, i) => powers.min + i * powers.step).map(p => <option key={p} value={p}>威力{p}</option>)}
          </select>
        )}
        {multihit && (
          <select aria-label="当たった回数" value={hits ?? Math.min(3, multihit[1])} onChange={e => setHits(Number(e.target.value))} style={chip(false)}>
            {Array.from({ length: multihit[1] - multihit[0] + 1 }, (_, i) => multihit[0] + i).map(n => <option key={n} value={n}>{n}回</option>)}
          </select>
        )}
      </div>

      <div aria-live="polite" style={{ marginTop: 12, fontSize: 13, color: t.text }}>
        {baseMove && !estimatedStat(baseMove, received ? 'attacker' : 'defender') && <p style={{ margin: 0 }}>{moveJa(moveName)}は、相手の振り方が2つ関わるので逆算できません。</p>}
        {after !== '' && before !== '' && !ready && <p style={{ margin: 0 }}>左に攻撃を受ける前、右に受けた後の数字を入れてください{received ? `（最大${maxHp}）` : ''}。</p>}
        {result?.kind === 'none' && (
          <p style={{ margin: 0 }}>
            {result.tooBig
              ? '特化でもここまでは減りません。急所、ランク、天候、技が合っているか確かめてください。'
              : 'どの振り方でも、もっと減るはずです。壁、ランク、天候、技が合っているか確かめてください。'}
          </p>
        )}
        {result?.kind === 'fit' && (
          <>
            <p style={{ margin: '0 0 8px' }}>{displayPokemonName(opponent.rosterName)}の候補（押すと、あとの計算に使います）</p>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {result.candidates.slice(0, 5).map(c => (
                <li key={`${c.ability}|${c.item}`}>
                  <div style={{ fontWeight: 700, marginBottom: 5 }}>{title(c)}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {c.fits.map(f => <button key={f.label} aria-pressed={applies(c, f)} onClick={() => apply(c, f)} style={chip(applies(c, f))}>{f.label}</button>)}
                  </div>
                  {c.common && <div style={{ marginTop: 4, fontSize: 11, color: t.textMuted }}>{c.detail}</div>}
                </li>
              ))}
            </ul>
          </>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14, marginTop: ready || undo ? 10 : 0 }}>
          {ready && to > 0 && (
            <button onClick={() => { setBefore(after); setAfter(''); onCond({ ...cond, isCrit: false }); }} style={chip(false)}>次の攻撃へ（{after}{unit}から）</button>
          )}
          {undo && (
            <button onClick={() => { onGuess(undo); setUndo(null); }} style={{ padding: '8px 0', border: 0, background: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 700, color: t.accentAtk }}>
              選んだ型を取り消す
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
