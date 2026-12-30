// V4.3.181 — Klan savaşı kadro anlık görüntüsü ("Takımım" kadrosu).
// İstemci ilk 11 + yedekler + taktik + teknik ekip bilgisini gönderir; sunucu şemayı/aralıkları doğrular, özelliklerden genel gücü YENİDEN hesaplar
// (istemcinin beyan ettiği ovr kabul edilmez), canlı kayıt olarak saklar ve savaş kilitlenince savaşa özel donmuş kopya alır.
// Savaş gücü = Takımım ekranındaki formülün aynısı: ilk 11 genel güç ortalaması (1 ondalık). Eşleştirme, simülasyon ve ekran aynı kaydı kullanır.
// SINIR: sunucu istemcinin oyuncu özelliklerinin gerçekliğini doğrulayamaz (kayıt cihazdadır); yalnız tutarlılık, aralık ve tekrar kontrolü yapılır.
import * as S from '@fi/shared';
import type { Store } from './store';

export interface WarSnap { v: 1; uid: number; rev: number; at: number; formationId: string; lineupIds: string[]; benchIds: string[]; players: S.Player[]; tactics: any; chemistry: number; morale: number; tactical: number; staffBonus: number; power: number; coach?: string }
type Err = { error: string };
const POS = new Set<string>(S.POSITIONS as readonly string[]);
const int = (v: any, lo: number, hi: number) => Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi;
const cl = (v: any, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const str = (v: any, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, max);
/** İlk 11 gücü: her futbolcu dizilişteki mevkisinin etkin GEN'iyle sayılır (oyun ekranı ve maç motoruyla aynı ovrAt). */
export const powerOf = (xi: S.Player[], formationId?: string) => { const sl = S.getFormation(formationId || '4-4-2').slots; return S.xiPower(xi.map((player, i) => ({ player, pos: formationId && sl[i] ? sl[i].pos : player.position }))); };
const key = (uid: number) => `wsnap:${uid}`; const fkey = (warId: string, uid: number) => `wsnapf:${warId}:${uid}`;

export class WarSnaps {
  constructor(private store: Store, private now: () => number = Date.now) {}
  /** Tek oyuncuyu doğrular ve temizler; özelliklerden ovr'yi yeniden hesaplar. */
  private cleanPlayer(raw: any, seen: Set<string>): S.Player | Err {
    if (!raw || typeof raw !== 'object') return { error: 'bad_player' }; const id = str(raw.id, 48); if (!id || seen.has(id)) return { error: 'dup_player' }; seen.add(id);
    if (!POS.has(raw.position)) return { error: 'bad_position' }; const a = raw.attrs; if (!a || typeof a !== 'object') return { error: 'bad_attrs' };
    const attrs: any = {}; for (const k of Object.keys(a)) { if (!int(a[k], 1, 99)) return { error: 'bad_attrs' }; attrs[k] = Math.round(Number(a[k])); }
    if (Object.keys(attrs).length < 10 || Object.keys(attrs).length > 60) return { error: 'bad_attrs' };
    const p: any = { ...raw }; p.id = id; p.name = str(raw.name, 40) || 'Oyuncu'; p.attrs = attrs; p.position = raw.position; p.altPositions = Array.isArray(raw.altPositions) ? raw.altPositions.filter((x: any) => POS.has(x)).slice(0, 4) : [];
    try { p.ovr = S.computeOvr(attrs, p.position); } catch { return { error: 'bad_attrs' }; }
    p.age = Math.round(cl(raw.age, 15, 45, 25)); p.fitness = Math.round(cl(raw.fitness, 0, 100, 100)); p.fatigue = Math.round(cl(raw.fatigue, 0, 100, 0)); p.morale = Math.round(cl(raw.morale, 0, 100, 60)); p.form = Math.round(cl(raw.form, 0, 100, 60));
    p.suspension = 0; /* lig/kupa cezası klan maçını etkilemez */ p.injury = raw.injury && typeof raw.injury === 'object' ? { type: str(raw.injury.type, 30) || 'muscle', matchesLeft: Math.round(cl(raw.injury.matchesLeft, 1, 99, 1)) } : null;
    p.potential = Math.round(cl(raw.potential, p.ovr, 99, p.ovr)); p.level = Math.round(cl(raw.level, 1, 100, 1)); p.stars = Math.round(cl(raw.stars, 1, 7, 1)); p.nationality = str(raw.nationality, 3) || 'TR'; p.portrait = str(raw.portrait, 80); p.gender = raw.gender === 'F' ? 'F' : 'M';
    p.foot = raw.foot === 'L' ? 'L' : 'R'; p.weakFoot = Math.round(cl(raw.weakFoot, 1, 5, 3)); p.heightCm = Math.round(cl(raw.heightCm, 140, 220, 180)); p.weightKg = Math.round(cl(raw.weightKg, 40, 130, 75));
    p.skills = []; p.stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : undefined; if (!p.stats) delete p.stats; p.contract = { salary: 0, seasonsLeft: 1 }; p.marketValue = 0; p.style = str(raw.style, 30); p.xp = 0; p.devPoints = 0; delete p.tp; delete p.xf; delete p.upg;
    return p as S.Player;
  }
  async submit(uid: number, b: any): Promise<{ ok: true; power: number; rev: number } | Err> {
    if (!b || !Array.isArray(b.players) || b.players.length < 11 || b.players.length > 26) return { error: 'bad_squad' };
    const caps = ((await this.store.kvGet(`ovrcap:${uid}`)) as Record<string, number> | undefined) || {}; const seen = new Set<string>(); const players: S.Player[] = []; for (const r of b.players) { const p = this.cleanPlayer(r, seen); if ('error' in p) return p; const c = caps[p.id]; if (c > 0) for (let i = 0; i < 99 && p.ovr > c; i++) { for (const k of Object.keys(p.attrs) as (keyof typeof p.attrs)[]) (p.attrs as any)[k] = Math.max(1, (p.attrs as any)[k] - 1); p.ovr = S.computeOvr(p.attrs, p.position); } /* V4.3.248: gücü doğrulanamayan futbolcu, sunucunun bildiği son güçle sayılır */ players.push(p); }
    const ids = new Set(players.map((p) => p.id)); let lineupIds: string[] = Array.isArray(b.lineupIds) ? b.lineupIds.map(String) : []; const benchIds: string[] = Array.isArray(b.benchIds) ? b.benchIds.map(String).slice(0, 9) : [];
    if (lineupIds.length !== 11 || new Set(lineupIds).size !== 11 || !lineupIds.every((i) => ids.has(i))) return { error: 'bad_lineup' }; if (!benchIds.every((i) => ids.has(i) && !lineupIds.includes(i))) return { error: 'bad_bench' };
    const byId = new Map(players.map((p) => [p.id, p])); if (lineupIds.filter((i) => byId.get(i)!.position === 'GK').length !== 1) return { error: 'need_one_gk' };
    const formationId = str(b.formationId, 12) || '4-4-2'; lineupIds = S.enforceKeeper(players, lineupIds, S.getFormation(formationId).slots); // kaleci yanlış mevkideyse sunucu düzeltir
    const cur = (await this.store.kvGet(key(uid))) as WarSnap | undefined; const power = powerOf(lineupIds.map((i) => byId.get(i)!), formationId);
    const snap: WarSnap = { v: 1, uid, rev: (cur?.rev || 0) + 1, at: this.now(), formationId, lineupIds, benchIds, players: players.filter((p) => lineupIds.includes(p.id) || benchIds.includes(p.id)), tactics: b.tactics && typeof b.tactics === 'object' ? b.tactics : {}, chemistry: Math.round(cl(b.chemistry, 0, 100, 55)), morale: Math.round(cl(b.morale, 0, 100, 60)), tactical: Math.round(cl(b.tactical, 0, 100, 55)), staffBonus: cl(b.staffBonus, 0, 0.04, 0), power, coach: str(b.coach, 40) || undefined };
    await this.store.kvPut(key(uid), snap); return { ok: true as const, power, rev: snap.rev };
  }
  async get(uid: number): Promise<WarSnap | null> { return ((await this.store.kvGet(key(uid))) as WarSnap | undefined) ?? null; }
  /** Savaş kilitlenirken kadro dondurulur: sonraki kadro değişiklikleri bu savaşı etkilemez. Zaten donmuşsa aynısı döner. */
  async freeze(warId: string, uid: number): Promise<WarSnap | null> {
    const ex = (await this.store.kvGet(fkey(warId, uid))) as WarSnap | undefined; if (ex) return ex; const live = await this.get(uid); if (!live) return null;
    const ok = await this.store.kvPutIfAbsent(fkey(warId, uid), live); return ok ? live : (((await this.store.kvGet(fkey(warId, uid))) as WarSnap | undefined) ?? live);
  }
  async frozen(warId: string, uid: number): Promise<WarSnap | null> { return ((await this.store.kvGet(fkey(warId, uid))) as WarSnap | undefined) ?? null; }
  /** Maç öncesi uygunluk: sakat, cezalı (kulüp ligi cezası değil, klana özel oyuncu cezası) ve çok yorgun oyuncular çıkarılır; kadro yedeklerle tamamlanır. */
  eligible(s: WarSnap, clanBans: Record<string, number>) {
    const ok = (p: S.Player) => !p.injury && !(clanBans[p.id] > 0) && p.fitness >= 25; const byId = new Map(s.players.map((p) => [p.id, p])); const xiAll = s.lineupIds.map((i) => byId.get(i)!).filter(Boolean); const bench = s.benchIds.map((i) => byId.get(i)!).filter(Boolean);
    const xi: S.Player[] = []; const spare = bench.filter(ok).sort((a, b) => b.ovr - a.ovr); const out: string[] = [];
    const slots = S.getFormation(s.formationId).slots; for (const [n, p] of xiAll.entries()) { if (ok(p)) { xi.push(p); continue; } const pos = slots[n]?.pos || p.position; const fit = (q: S.Player) => (!S.canPlayAt(q, pos) ? -1 : S.ovrAt(q, pos)); /* sahadaki mevkide etkin GEN'i en yüksek yedek */ let j = -1; spare.forEach((q, i) => { const v = fit(q); if (v >= 0 && (j < 0 || v > fit(spare[j]))) j = i; }); if (j >= 0) { out.push(p.id); xi.push(spare.splice(j, 1)[0]); } else xi.push(p); /* yedek yoksa oyuncu yine de oynar */ }
    return { xi, bench: [...spare, ...bench.filter((b) => !ok(b) && !(clanBans[b.id] > 0)) /* cezalı futbolcu kulübede de yer almaz: canlı maçta oyuna alınamaz */], out, power: powerOf(xi, s.formationId) };
  }
}
