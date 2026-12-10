import type { Save } from './state';
import { clubDef, MY_ID } from './state';
import * as MT from './matchToasts';
import { kindOf, msOf, stateOf } from './matchHold';
MT.addClock(() => (cur && cur.phase === 'live' ? cur.min : undefined));

/** Otomatik (arka plan) maçlar için üst skor şeridi: yeni maç başlayınca 0-0 CANLI, goller sırayla efektle girer, biter, bir süre sonra kaybolur. Eski maçın skoru yeni maç başlarken temizlenir. */
export interface Banner { id: number; phase: 'live' | 'final'; home: string; away: string; homeId?: string; awayId?: string; sc: [number, number]; pop: number; round: number; min?: number; st?: 'play' | 'pause' | 'var' | 'ht'; reds?: [number, number]; flash?: 'home' | 'away' }
let cur: Banner | null = null, ver = 0, seq = 0, timers: ReturnType<typeof setTimeout>[] = []; const subs = new Set<() => void>();
const bump = () => { ver++; subs.forEach((f) => f()); };
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const get = () => cur; export const version = () => ver;
const clear = () => { timers.forEach(clearTimeout); timers = []; };
export const hide = () => { clear(); if (cur) { cur = null; bump(); } };
export const STEP_MS = 700, HOLD_MS = 10_000;
/** Sıralı gol listesi: [{side:'home'|'away'}] dakikaya göre. */
export function goalSteps(ev: { m: number; ty: string; side: 'home' | 'away' }[] | undefined, final: [number, number]): ('home' | 'away')[] {
  const g = (ev || []).filter((e) => e.ty === 'goal' || e.ty === 'penaltyScored' || e.ty === 'ownGoal').sort((a, b) => a.m - b.m).map((e) => e.side); const h = g.filter((x) => x === 'home').length, a = g.filter((x) => x === 'away').length;
  if (h === final[0] && a === final[1]) return g; const out: ('home' | 'away')[] = []; for (let i = 0; i < final[0]; i++) out.push('home'); for (let i = 0; i < final[1]; i++) out.push('away'); return out;
}
/** Bitmiş son maçı (s.history[0]) animasyonla oynat. Eski şerit hemen yenisiyle değişir. */
export function play(s: Save, opts: { stepMs?: number; holdMs?: number; liveMs?: number } = {}) {
  const h = s.history[0]; if (!h) return; clear(); const mine = h.home; const hid = mine ? MY_ID : h.opp, aid = mine ? h.opp : MY_ID; const nm = (id: string) => (id === MY_ID ? s.club.short : clubDef(s, id).short);
  const final: [number, number] = h.sc ? [h.sc[0], h.sc[1]] : mine ? [h.gf, h.ga] : [h.ga, h.gf]; const steps = goalSteps(h.ev as any, final); const id = ++seq; const step = opts.stepMs ?? STEP_MS;
  cur = { id, phase: 'live', home: nm(hid), away: nm(aid), homeId: hid, awayId: aid, sc: [0, 0], pop: 0, round: h.round, min: 0 }; bump(); let t = step; const sc: [number, number] = [0, 0];
  if (opts.liveMs) { /* CANLI akış: gerçek gol dakikalarına göre (dakika/90 × süre); dakika sayacı ilerler, gol efektle girer, sonra BİTTİ */
    const ev = ((h.ev as any[]) || []).filter((e) => e.ty === 'goal' || e.ty === 'penaltyScored' || e.ty === 'ownGoal').sort((a, b) => a.m - b.m); const list = ev.length === steps.length ? ev.map((e) => ({ m: e.m as number, side: e.side as 'home' | 'away' })) : steps.map((side, i) => ({ m: Math.round(((i + 1) * 85) / (steps.length + 1)), side }));
    const redEv = ((h.ev as any[]) || []).filter((e) => e.ty === 'red' || e.ty === 'secondYellow'), redsAt = (m: number): [number, number] => [redEv.filter((e) => e.side === 'home' && e.m <= m).length, redEv.filter((e) => e.side === 'away' && e.m <= m).length];
    const per = opts.liveMs / 90;
    /* Duraklamalar (gol/kırmızı/penaltı/sakatlık/VAR/devre arası): olaydan SONRAki dakikalar gerçek süre kadar ertelenir; saat durur, ikon sarı/mavi olur */
    const holds = [...((h.ev as any[]) || []).map((e) => { const k = kindOf({ type: e.ty === 'ownGoal' ? 'goal' : e.ty }); return k && k !== 'ht' ? { m: Math.max(1, e.m as number), k, ms: msOf(k) } : null; }).filter(Boolean) as { m: number; k: any; ms: number }[], { m: 45, k: 'ht' as const, ms: msOf('ht') }].filter((x) => x.ms > 0).sort((a, b) => a.m - b.m);
    const off = (m: number) => holds.reduce((a, x) => a + (x.m < m ? x.ms : 0), 0), T = (m: number) => m * per + off(m);
    for (const x of holds) { timers.push(setTimeout(() => { if (cur && cur.id === id && cur.phase === 'live') { cur = { ...cur, st: stateOf(x.k) as any }; bump(); } }, x.m * per + off(x.m) + 3)); timers.push(setTimeout(() => { if (cur && cur.id === id && cur.phase === 'live') { cur = { ...cur, st: 'play' }; bump(); } }, x.m * per + off(x.m) + x.ms)); }
    for (let m = 1; m <= 90; m += 1) timers.push(setTimeout(() => { if (cur && cur.id === id && cur.phase === 'live') { cur = { ...cur, min: m, reds: redsAt(m) }; bump(); } }, T(m)));
    /* Maç bildirimleri: geçmiş kaydındaki GERÇEK motor olayları, dakikalarında (gol dışındakiler dahil) akar; devre arası ve maç sonu eklenir */
    const mode = (s.settings.matchNotif || 'compact') as MT.MNMode, mySide: 'home' | 'away' = mine ? 'home' : 'away', ctx: MT.Ctx = { mySide, home: nm(hid), away: nm(aid), tr: s.lang !== 'en' }, scAt = (m: number): [number, number] => { let a = 0, b = 0; for (const g of list) if (g.m <= m) (g.side === 'home' ? a++ : b++); return [a, b]; };
    if (mode !== 'off' && mode !== 'strip') {
      const all = ((h.ev as any[]) || []).filter((e) => e.ty !== 'goal' && e.ty !== 'penaltyScored' && e.ty !== 'ownGoal'); const goals = ev.length === steps.length ? ev : [];
      const emit = (raw: MT.RawEv) => timers.push(setTimeout(() => { if (cur && cur.id === id) MT.ingest([raw.type === 'halftime' ? { ...raw, until: Date.now() + msOf('ht') } : raw], ctx, mode); }, T(Math.max(1, raw.minute)) + 5));
      all.forEach((e, i) => emit({ key: `auto${id}:${i}:${e.ty}:${e.n}`, type: e.ty, side: e.side, minute: e.m, playerName: e.n, otherName: e.a }));
      goals.forEach((e, i) => emit({ key: `auto${id}:g${i}`, type: e.ty === 'ownGoal' ? 'goal' : e.ty, side: e.side, minute: e.m, playerName: e.n, otherName: e.a, score: scAt(e.m) }));
      emit({ key: `auto${id}:ht`, type: 'halftime', side: 'home', minute: 45, score: scAt(45) }); timers.push(setTimeout(() => { if (cur && cur.id === id) MT.ingest([{ key: `auto${id}:ft`, type: 'fulltime', side: 'home', minute: 90, score: final }], ctx, mode); }, T(91) + 5));
    }
    for (const g of list) timers.push(setTimeout(() => { if (!cur || cur.id !== id) return; g.side === 'home' ? sc[0]++ : sc[1]++; cur = { ...cur, sc: [sc[0], sc[1]], pop: cur.pop + 1, flash: g.side }; bump(); timers.push(setTimeout(() => { if (cur && cur.id === id) { cur = { ...cur, flash: undefined }; bump(); } }, 1500)); }, T(Math.max(1, g.m))));
    const end = T(91); timers.push(setTimeout(() => { if (!cur || cur.id !== id) return; cur = { ...cur, phase: 'final', sc: final, pop: cur.pop + 1, min: 90, flash: undefined }; bump(); }, end)); timers.push(setTimeout(() => { if (cur && cur.id === id) hide(); }, end + (opts.holdMs ?? HOLD_MS))); return;
  }
  for (const side of steps) { timers.push(setTimeout(() => { if (!cur || cur.id !== id) return; side === 'home' ? sc[0]++ : sc[1]++; cur = { ...cur, sc: [sc[0], sc[1]], pop: cur.pop + 1 }; bump(); }, t)); t += step; }
  timers.push(setTimeout(() => { if (!cur || cur.id !== id) return; cur = { ...cur, phase: 'final', sc: final, pop: cur.pop + 1 }; bump(); }, t));
  timers.push(setTimeout(() => { if (cur && cur.id === id) hide(); }, t + (opts.holdMs ?? HOLD_MS)));
}
