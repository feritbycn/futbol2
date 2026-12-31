import { useRef, useState } from 'react';
import { sortBench, canPlayAt, ovrAt, teamStrength } from '@fi/shared';
import { PlayerCard, keeperMsg } from './card';
import { useGenMoves } from './genAnim';
import { Icon } from './common';
import { t } from '../i18n';

/** V3.2 A13: gerçek kartlarla oyuncu değişikliği. Sürükle-bırak (pointer, eşikli) + dokun-seç + klavye (Enter/Space). Doğrulamanın asıl kaynağı motor (engine.command 'sub'). */
export interface SubLine { id: string; pos: string; fit: number; sentOff?: boolean }
export interface SubViewProps {
  matchId: string; getActiveMatchId: () => string | undefined; finished: boolean;
  active: SubLine[]; bench: SubLine[]; byId: Map<string, any>; subsLeft: number; tr: boolean;
  /** Kimya/moral/taktik: verilirse güç, Takımım ekranındaki değerle aynı hesaplanır */ power?: { chemistry?: number; morale?: number; tactical?: number };
  isOn?: (id: string) => boolean;
  onApply: (outId: string, inId: string) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}
const ROW = (pos: string) => (pos === 'GK' ? 0 : /^(CB|LB|RB|LWB|RWB|SW|DF)/.test(pos) ? 1 : /^(CDM|CM|CAM|LM|RM|DM|AM|MF)/.test(pos) ? 2 : 3);
const ERR: Record<string, [string, string]> = {
  noSubsLeft: ['Değişiklik hakkı kalmadı.', 'No substitutions left.'], injured: ['Sakat oyuncu oyuna girmez.', 'Injured player cannot enter.'], unavailable: ['Bu oyuncu şu an girebilecek durumda değil.', 'Player unavailable.'],
  notOnPitch: ['Oyuncu sahada değil.', 'Player is not on the pitch.'], unknown: ['Oyuncu bulunamadı.', 'Player not found.'],
  gk: ['Bu mevkiye yalnızca kaleci yerleştirilebilir.', 'Only a goalkeeper can play in this position.'], gkField: ['Kaleci yalnızca kaleye yerleştirilebilir.', 'A goalkeeper can only play in goal.'],
};
const fc = (v: number) => (v < 50 ? '#ff7676' : v < 75 ? '#ffd166' : '#9fe3a0'); const sn = (p: any) => p.shortName || String(p.name).split(' ').slice(-1)[0];
export function SubView(P: SubViewProps) {
  const { tr } = P; const [out, setOut] = useState(''), [inn, setInn] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const [drag, setDrag] = useState<{ id: string; kind: 'out' | 'in'; x: number; y: number; moved: boolean } | null>(null); const st = useRef<{ id: string; kind: 'out' | 'in'; sx: number; sy: number; moved: boolean } | null>(null);
  const vh = typeof window !== 'undefined' ? window.innerHeight : 360; const cw = Math.max(28, Math.min(64, Math.floor(((vh - 122) / 4 - (vh < 395 ? 20 : 32)) / 1.34))); const L = (a: string, b: string) => (tr ? a : b); const posOf = (id: string) => P.active.find((l) => l.id === id)?.pos || '';
  const kp = P.active.find((l) => l.pos === 'GK'); const emergency = !!kp && P.byId.get(kp.id)?.position !== 'GK'; // kalede zorunlu olarak saha oyuncusu
  /** Motorla aynı kaleci kuralı (motor ayrıca doğrular). */
  const keeperErr = (o: string, i: string) => { const p = P.byId.get(i), at = posOf(o); if (!p || !at || canPlayAt(p, at as any) || (emergency && (o === kp!.id || p.position === 'GK'))) return ''; return keeperMsg(at); };
  const err = (e?: string) => { const m = e && ERR[e]; return m ? (tr ? m[0] : m[1]) : e || L('İşlem yapılamadı.', 'Could not apply.'); };
  const reason = (id: string, kind: 'out' | 'in'): string => {
    if (P.finished) return L('Maç bitti.', 'Match finished.'); if (P.getActiveMatchId() !== P.matchId) return L('Bu maç artık aktif değil.', 'Match is no longer active.');
    if (P.subsLeft <= 0) return L('Değişiklik hakkı kalmadı.', 'No substitutions left.');
    const p = P.byId.get(id); if (kind === 'in' && p && (p.injury || p.injured)) return L('Sakat oyuncu giremez.', 'Injured.'); if (kind === 'in' && p && p.suspension > 0) return L('Cezalı oyuncu giremez.', 'Suspended.'); return '';
  };
  const pick = (id: string, kind: 'out' | 'in') => { const r = reason(id, kind); if (r) { setMsg(r); return false; } const ke = kind === 'out' ? (inn && id !== out ? keeperErr(id, inn) : '') : out && id !== inn ? keeperErr(out, id) : ''; if (ke) { setMsg(ke); return false; } setMsg(''); kind === 'out' ? setOut(id === out ? '' : id) : setInn(id === inn ? '' : id); return true; };
  const pair = (o: string, i: string) => { const ke = keeperErr(o, i); if (ke) { setMsg(ke); return; } setOut(o); setInn(i); setMsg(''); };
  const down = (e: React.PointerEvent, id: string, kind: 'out' | 'in') => { st.current = { id, kind, sx: e.clientX, sy: e.clientY, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); };
  const move = (e: React.PointerEvent) => { const s = st.current; if (!s) return; if (!s.moved && Math.hypot(e.clientX - s.sx, e.clientY - s.sy) < 8) return; s.moved = true; setDrag({ id: s.id, kind: s.kind, x: e.clientX, y: e.clientY, moved: true }); };
  const up = (e: React.PointerEvent) => {
    const s = st.current; st.current = null; setDrag(null); if (!s) return;
    if (!s.moved) { pick(s.id, s.kind); return; }
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-sub-id]') as HTMLElement | null; if (!el) return;
    const tk = el.dataset.subKind as 'out' | 'in', tid = el.dataset.subId!; if (tk === s.kind) return;
    const o = s.kind === 'out' ? s.id : tid, i = s.kind === 'in' ? s.id : tid; const r = reason(o, 'out') || reason(i, 'in'); if (r) { setMsg(r); return; } pair(o, i);
  };
  const key = (e: React.KeyboardEvent, id: string, kind: 'out' | 'in') => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(id, kind); } };
  const apply = () => { if (busy || !out || !inn) return; const r = reason(out, 'out') || reason(inn, 'in'); if (r) return setMsg(r); setBusy(true); const fin = (res: { ok: boolean; error?: string }) => { setTimeout(() => setBusy(false), 350); if (res.ok) { setOut(''); setInn(''); setMsg(L('Değişiklik yapıldı.', 'Substitution made.')); } else setMsg(err(res.error)); }; const res0 = P.onApply(out, inn); if (res0 instanceof Promise) void res0.then(fin, () => fin({ ok: false })); else fin(res0); };
  const rows = [0, 1, 2, 3].map((r) => P.active.filter((l) => ROW(l.pos) === r));
  const moves = useGenMoves(P.active.map((l) => ({ p: P.byId.get(l.id), pos: l.pos })));
  const card = (l: SubLine, kind: 'out' | 'in') => { const p = P.byId.get(l.id); if (!p) return null; const sel = (kind === 'out' ? out : inn) === l.id; const no = kind === 'in' && !!out && !!keeperErr(out, l.id); const bad = !!(p.injury || p.suspension > 0) || no; const at = kind === 'out' ? l.pos : undefined; // yedekte doğal GEN
    return <div key={l.id} role="button" tabIndex={0} data-sub-id={l.id} data-sub-kind={kind} aria-pressed={sel} aria-label={`${p.name} ${l.pos} ${p.ovr} ${l.fit}%`} className={`sv-c ${kind}${sel ? ' sel' : ''}${bad ? ' bad' : ''}${drag?.id === l.id ? ' drg' : ''}`} onPointerDown={(e) => down(e, l.id, kind)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { st.current = null; setDrag(null); }} onKeyDown={(e) => key(e, l.id, kind)}>
      <PlayerCard p={p} variant="mini" selected={sel} bad={bad} hideStatus width={cw} pos={at} move={kind === 'out' ? moves.get(l.id) : undefined} />{kind === 'out' ? <span className="sv-t"><b>{sn(p)}</b><small><em>{t(`pos.${l.pos}`)}</em> <i style={{ color: fc(l.fit) }}>{l.fit}%</i></small></span> : <span className="sv-t"><b>{p.name}</b><small><em>{t(`pos.${p.position}`)}</em> GEN {p.ovr}{out && posOf(out) && !no ? ` → ${ovrAt(p, posOf(out) as any)}` : ''} · <i style={{ color: fc(l.fit) }}>{l.fit}%</i></small></span>}</div>; };
  const benchL = (() => { const m = new Map(P.bench.map((l) => [l.id, l])); const ps = P.bench.map((l) => P.byId.get(l.id)).filter(Boolean); return sortBench(ps as any[], (out ? posOf(out) : null) as any).map((p) => m.get(p.id)!); })();
  /** Onaydan önce takım gücü etkisi: Takımım ekranıyla aynı teamStrength hesabı, sahadaki mevkiler ve güncel kondisyonla. */
  const power = (swap: boolean) => { const fitOf = (id: string) => (P.active.find((l) => l.id === id) || P.bench.find((l) => l.id === id))?.fit ?? 100; const at = (id: string) => ({ ...P.byId.get(id), fitness: fitOf(id) }); const ids = P.active.map((l) => (swap && l.id === out ? inn : l.id)); if (ids.some((i) => !P.byId.get(i)?.attrs)) return null; const rest = P.bench.map((l) => (swap && l.id === inn ? out : l.id)).filter((i) => P.byId.get(i)?.attrs).map(at); return teamStrength(P.active.map((l, i) => ({ player: at(ids[i]), slot: { pos: l.pos, x: 0, y: 0 }, slotIndex: i })) as any, rest as any, P.power); };
  const pw0 = out && inn ? power(false) : null, pw1 = out && inn ? power(true) : null; const pd = pw0 && pw1 ? Math.round((pw1.effective - pw0.effective) * 10) / 10 : 0;
  const po = out ? P.byId.get(out) : null, pi = inn ? P.byId.get(inn) : null;
  return <div className="sv" role="dialog" aria-label={L('Oyuncu değişikliği', 'Substitutions')}>
    <div className="sv-h"><b className="gold">{L('Oyuncu Değişikliği', 'Substitutions')}</b><span className="sm mut">{L('Kalan hak', 'Left')}: <b>{P.subsLeft}</b></span><button className="btn sm sec" onClick={P.onClose}>{L('Kapat', 'Close')}</button></div>
    <div className="sv-b">
      <div className="sv-p" aria-label={L('Sahadaki oyuncular', 'On pitch')}>{rows.map((r, i) => <div key={i} className="sv-r">{r.map((l) => card(l, 'out'))}</div>).reverse()}</div>
      <div className="sv-bn" aria-label={L('Yedekler', 'Bench')}><div className="sm mut">{L('Yedekler — sürükle ya da seç', 'Bench — drag or tap')}</div><div className="sv-bl">{P.bench.length ? benchL.map((l) => card(l, 'in')) : <span className="mut sm">{L('Yedek oyuncu kalmadı.', 'No bench left.')}</span>}</div></div>
    </div>
    <div className="sv-bar" role="status">{msg && <span className="sv-m">{msg}</span>}<span className="sp sm">{po && pi ? <><b style={{ color: '#ff9d9d' }}>{po.name}</b> <Icon name="swap" size={13} /> <b style={{ color: '#9fe3a0' }}>{pi.name}</b>{pi.attrs ? <span className="mut"> · GEN {ovrAt(pi, posOf(out) as any)}{ovrAt(pi, posOf(out) as any) !== pi.ovr ? ` (${pi.ovr})` : ''}</span> : null}{pw0 && pw1 ? <span> · {L('Takım gücü', 'Team power')} {pw0.effective} → {pw1.effective} <b style={{ color: pd > 0 ? '#9fe3a0' : pd < 0 ? '#ff9d9d' : undefined }}>({pd > 0 ? '+' : ''}{pd})</b></span> : null}</> : L('Çıkacak ve girecek oyuncuyu seçin.', 'Choose a player out and one in.')}</span>
      <button className="btn sec sm" disabled={!out && !inn} onClick={() => { setOut(''); setInn(''); setMsg(''); }}>{L('İptal', 'Cancel')}</button><button className="btn sm" disabled={!out || !inn || busy} onClick={apply}>{L('Değişikliği Onayla', 'Confirm Substitution')}</button></div>
    {drag && P.byId.get(drag.id) && <div className="sv-ghost" style={{ left: drag.x, top: drag.y }}><PlayerCard p={P.byId.get(drag.id)} variant="mini" hideStatus width={cw} /></div>}
  </div>;
}
