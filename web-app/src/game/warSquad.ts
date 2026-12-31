// V4.3.181 — Klan savaşı: "Takımım" kadrosu sunucuya gönderilir (savaş gücü = Takımım gücü) ve klan maçı etkileri oyuncu kayıtlarına BİR KEZ işlenir.
// Sunucu: şemayı/aralıkları doğrular, özelliklerden genel gücü yeniden hesaplar, savaş kilitlenince kadroyu dondurur, maç etkilerini (kondisyon, kart, sakatlık, moral) hesaplar.
// İstemci: yalnız kendi kayıtlarına, maç anahtarı başına tek sefer uygular (save.warFx). Kırmızı/sarı cezalar klana özel sunucu kaydındadır; lig/kupa cezasına (p.suspension, p.yAcc) DOKUNULMAZ.
import { useEffect } from 'react';
import { api, getSess } from './online';
import { useStore } from './store';
import { mySetup, type Save } from './state';
import * as IR from './injuryRt';
import * as WB from './warBg';
import * as Career from './careerHist';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const slim = (p: any) => ({ id: p.id, name: p.name, gender: p.gender, age: p.age, nationality: p.nationality, heightCm: p.heightCm, weightKg: p.weightKg, foot: p.foot, weakFoot: p.weakFoot, position: p.position, altPositions: p.altPositions, attrs: p.attrs, ovr: p.ovr, potential: p.potential, stars: p.stars, level: p.level, form: p.form, fitness: p.fitness, fatigue: p.fatigue, morale: p.morale, injury: p.injury ? { type: p.injury.type, matchesLeft: p.injury.matchesLeft } : null, suspension: 0, portrait: p.portrait, style: p.style });
/** Takımım kadrosundan sunucuya gönderilecek anlık görüntü (ilk 11 + yedekler + taktik + teknik ekip katkısı). */
export function buildSnapshot(s: Save) {
  const st: any = mySetup(s); const lineup = st.lineup.map((l: any) => l.player); const bench = (st.bench || []).slice(0, 7);
  return { players: [...lineup, ...bench].map(slim), lineupIds: lineup.map((p: any) => p.id), benchIds: bench.map((p: any) => p.id), formationId: st.formationId, tactics: st.tactics, chemistry: st.chemistry, morale: st.morale, tactical: st.tactical, staffBonus: st.staffBonus, coach: (s as any).coach?.name };
}
let lastSig = ''; let busy = false;
const sigOf = (b: ReturnType<typeof buildSnapshot>) => b.players.map((p: any) => `${p.id}:${p.ovr}:${p.fitness}:${p.injury ? 1 : 0}`).join('|') + b.formationId + JSON.stringify(b.tactics) + b.lineupIds.join(',');
export async function syncWarSquad(force = false): Promise<number | null> {
  if (busy || !getSess()) return null; const s = useStore.getState().save as Save | null; if (!s) return null; let b: ReturnType<typeof buildSnapshot>; try { b = buildSnapshot(s); } catch { return null; }
  const sig = sigOf(b); if (!force && sig === lastSig) return null; busy = true;
  try { const r = await api<any>('POST', '/api/war/team-squad', b); if (r.ok) { lastSig = sig; return r.data?.power ?? null; } return null; } finally { busy = false; }
}
/** V4.3.263 — Arena maçından önce GÜNCEL kadroyu sunucuya yazar ve sonucu bildirir. Süren arka plan gönderimi beklenir (o sırada yapılan kadro değişikliği atlanmaz); gönderilemezse maç eski kadroyla başlatılmaz. */
export async function pushSquad(): Promise<{ ok: true; power: number | null } | { ok: false; err: string }> {
  if (!getSess()) return { ok: false, err: 'network' }; for (let i = 0; busy && i < 80; i++) await new Promise((r) => setTimeout(r, 100)); const s = useStore.getState().save as Save | null; if (!s) return { ok: false, err: 'no_squad' }; let b: ReturnType<typeof buildSnapshot>; try { b = buildSnapshot(s); } catch { return { ok: false, err: 'no_squad' }; }
  busy = true; try { const r = await api<any>('POST', '/api/war/team-squad', b, undefined, { timeoutMs: 9000 }); if (r.ok) { lastSig = sigOf(b); return { ok: true, power: r.data?.power ?? null }; } return { ok: false, err: r.status === 0 ? 'network' : r.data?.error || 'squad_sync' }; } finally { busy = false; }
}
export interface FxItem { key: string; idx: number; ga: number; gb: number; mine: 'a' | 'b'; fx: any }
/** Bir klan maçının etkilerini oyuncu kayıtlarına işler; aynı anahtar ikinci kez UYGULANMAZ. */
export function applyFx(s: Save, it: FxItem): boolean {
  const done: string[] = ((s as any).warFx ||= []); if (done.includes(it.key)) return false; done.push(it.key); if (done.length > 300) done.splice(0, done.length - 300);
  const byId = new Map(s.players.map((p) => [p.id, p])); const fx = it.fx; const fit: Record<string, [number, number]> = {}; for (const ps of fx.players) { const q: any = byId.get(ps.id); if (q) fit[ps.id] = [Math.round(q.fitness), Math.round(clamp(ps.fitnessEnd, 0, 100))]; }
  { const rep: any[] = ((s as any).warRep ||= []); rep.unshift({ key: it.key, at: Date.now(), ga: it.ga, gb: it.gb, mine: it.mine, fx, fit }); if (rep.length > 12) rep.length = 12; }
  const played = new Set<string>(fx.players.map((x: any) => x.id));
  for (const ps of fx.players) {
    const p: any = byId.get(ps.id); if (!p) continue; p.fitness = clamp(ps.fitnessEnd, 0, 100); p.fatigue = clamp((p.fatigue || 0) + ps.minutes * 0.18, 0, 100);
    p.xp += Math.round(ps.minutes / 9) + ps.goals * 3 + ps.assists * 2; p.form = clamp(p.form + (ps.rating - 6.5) * 4, 10, 95); p.morale = clamp(p.morale + fx.moraleDelta, 10, 100);
    while (p.xp >= 60 + p.level * 14 && p.level < 100) { p.xp -= 60 + p.level * 14; p.level++; p.devPoints++; }
  }
  for (const inj of fx.injuries) { const p: any = byId.get(inj.playerId); if (p) { try { Career.recordInjury(s, p, String(inj.type), inj.matches); } catch { /* geçmiş kaydı yazılamasa da sakatlık işlenir */ } IR.apply(s, p, inj, Date.now()); } }
  void played;
  return true;
}
/** Sunucudan kendi klan maçı etkilerini çeker ve yeni olanları işler. */
export async function pullWarFx(warId: string): Promise<number> {
  if (!getSess()) return 0; const r = await api<any>('GET', `/api/war/${encodeURIComponent(warId)}/fx`); if (!r.ok || !Array.isArray(r.data?.items)) return 0; let n = 0;
  const fresh = (r.data.items as FxItem[]).filter((it) => !((useStore.getState().save as any)?.warFx || []).includes(it.key)); if (!fresh.length) return 0;
  useStore.getState().mutate((s: Save) => { for (const it of fresh) if (applyFx(s, it)) n++; });
  return n;
}
/** Uygulama açıkken: kadro değişince sunucuya gönder, devam eden/yakın savaşların maç etkilerini çek. */
export function useWarSquadSync() {
  useEffect(() => {
    let live = true; const tick = async () => { if (!live || document.hidden || !getSess() || !useStore.getState().save) return; await syncWarSquad();
      const me = await api<any>('GET', '/api/war/me'); const ids = new Set<string>(); for (const a of (me.data?.actives || []) as any[]) if (a?.id) ids.add(a.id);
      /* V4.3.206: kendi canlı klan maçım sürüyorsa (uygulama yeniden açıldı / rakip başlattı) üst çubuk skoru ve bildirimler için arka planda izle */
      { const uid = getSess()?.id; for (const a of (me.data?.actives || []) as any[]) for (const l of (a.lives || []) as any[]) { const p = (a.pairs || [])[l.idx] || []; if (uid && p.includes(uid) && !WB.getActive()) WB.startWarNet({ ref: { warId: a.id, idx: l.idx }, key: `war:${a.id}:${l.idx}`, side: p[0] === uid ? 'home' : 'away', tags: [String(a.A?.tag || 'EV'), String(a.B?.tag || 'DEP')], crests: [a.A?.crest, a.B?.crest] }); } }
      const h = await api<any>('GET', '/api/war/history?n=5'); for (const a of (h.data?.items || []) as any[]) if (a?.id) ids.add(a.id); for (const id of ids) await pullWarFx(id); };
    const t0 = setTimeout(() => void tick(), 4000); const t = setInterval(() => void tick(), 45_000); return () => { live = false; clearTimeout(t0); clearInterval(t); };
  }, []);
}
