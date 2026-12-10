// 58/64 Menajer eğitimi: isteğe bağlı, atlanabilir, yeniden açılabilir görev rehberi. İlerleme GERÇEK işlemlerden gelir
// (takım kuruldu, ilk 11/taktik gerçekten değişti, maç oynandı, ekran açıldı...). Ödül adım başına tek sefer; menajer düzeyinde saklanır
// (yeni takım/yeniden giriş ödülü tekrar vermez). Kaydedilen adım ilerlemesi geri alınmaz (yapışkan).
import type { Save } from './state';
import * as C from './club';

export interface Step { id: string; reward: number; go: string; kind: 'auto' | 'mark' | 'visit'; visit?: string[] }
export const STEPS: Step[] = [
  { id: 'club', reward: 500, go: 'team', kind: 'auto' }, { id: 'lineup', reward: 500, go: 'team', kind: 'mark' }, { id: 'tactics', reward: 500, go: 'tactics', kind: 'mark' },
  { id: 'match', reward: 500, go: 'matches', kind: 'auto' }, { id: 'transfer', reward: 500, go: 'transfer', kind: 'visit', visit: ['transfer', 'worldMarket'] },
  { id: 'calendar', reward: 500, go: 'calendar', kind: 'visit', visit: ['calendar'] }, { id: 'clan', reward: 500, go: 'clan', kind: 'auto' },
  { id: 'store', reward: 500, go: 'store', kind: 'visit', visit: ['store', 'shop'] }, { id: 'backup', reward: 500, go: 'saveSafety', kind: 'visit', visit: ['saveSafety'] },
];
export const COMPLETE_BONUS = 1500; export const BADGE = 'AEğitim';
export interface GuideRec { skipped: boolean; done: Record<string, 1>; rewarded: Record<string, 1>; completed: boolean }
export const gOf = (s: Save): GuideRec => { const a = s as any; return (a.guide ||= { skipped: false, done: {}, rewarded: {}, completed: false } as GuideRec); };
const hasTeam = (s: Save) => !(s as any).pendingClub && !!s.club?.name;
const autoDone = (s: Save, id: string) => id === 'club' ? hasTeam(s) : id === 'match' ? hasTeam(s) && (s.history?.length ?? 0) > 0 : id === 'clan' ? !!s.clan : id === 'transfer' ? (s.stats?.bought ?? 0) > 0 || (s.watchlist?.length ?? 0) > 0 : false;
/** Gerçek bir işlem yapıldığında çağrılır (ilk 11 / taktik). Kayıtlı olmayan adım kimliği yok sayılır. */
export function mark(s: Save, id: string) { const st = STEPS.find((x) => x.id === id); if (st && st.kind === 'mark') gOf(s).done[id] = 1; }
export function visit(s: Save, route: string) { const g = gOf(s); for (const st of STEPS) if (st.visit?.includes(route) && !g.done[st.id]) { g.done[st.id] = 1; } }
export interface StepView { id: string; done: boolean; next: boolean; reward: number; paid: boolean; go: string }
export function view(s: Save): { steps: StepView[]; n: number; total: number; next: StepView | null; skipped: boolean; complete: boolean } {
  const g = gOf(s); let found = false; const steps = STEPS.map((st) => { const done = !!g.done[st.id] || autoDone(s, st.id); const next = !done && !found; if (next) found = true; return { id: st.id, done, next, reward: st.reward, paid: !!g.rewarded[st.id], go: st.go }; });
  const n = steps.filter((x) => x.done).length; return { steps, n, total: STEPS.length, next: steps.find((x) => x.next) || null, skipped: g.skipped, complete: n === STEPS.length };
}
/** Tamamlananları yapışkan kaydeder, ödülleri tek sefer verir (takım yoksa bekletir). Yeni ödemeleri döner. */
export function sync(s: Save): { paid: string[]; total: number } {
  const g = gOf(s); const v = view(s); const paid: string[] = []; let total = 0;
  for (const st of v.steps) if (st.done) { g.done[st.id] = 1; if (!g.rewarded[st.id] && hasTeam(s)) { if (C.book(s, { cat: 'other', amt: st.reward, key: `guide:${st.id}`, note: 'guide' })) { total += st.reward; } g.rewarded[st.id] = 1; paid.push(st.id); } }
  if (v.complete && !g.completed && hasTeam(s) && Object.keys(g.rewarded).length === STEPS.length) { g.completed = true; if (C.book(s, { cat: 'other', amt: COMPLETE_BONUS, key: 'guide:complete', note: 'guide' })) total += COMPLETE_BONUS; if (!s.claimed.includes(BADGE)) s.claimed.push(BADGE); paid.push('complete'); }
  return { paid, total };
}
export const skip = (s: Save) => { gOf(s).skipped = true; };
export const reopen = (s: Save) => { gOf(s).skipped = false; };
/** Ana ekran kartı: atlanmadıysa ve bitmediyse görünür. */
export const shouldPrompt = (s: Save) => { const v = view(s); return !v.skipped && !v.complete; };
