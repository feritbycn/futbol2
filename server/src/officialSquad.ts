// 10/64 Resmi klan kadrosu: kullanıcıya ait, KALICI ve sunucu otoriter. İstemciden kadro/ovr/puan alınmaz.
// Başlangıç: sunucuda kazanılmış klan XP'sinden bir kez üretilir (güvenilir başlangıç); sonrası yalnız sunucu işlemleriyle değişir.
// Ayrı rekabetçi ekonomi: "resmi puan" (RP) yalnız resmi klan maçlarından kazanılır; oyun içi TL/elmas/reklam/satın alma buraya geçmez.
import * as S from '@fi/shared';
import { Store } from './store';

type Err = { error: string };
const POS: S.Position[] = ['GK', 'GK', 'GK', 'CB', 'CB', 'CB', 'CB', 'LB', 'RB', 'CDM', 'CDM', 'CM', 'CM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST', 'ST', 'CF'];
const STARTERS = new Set([0, 3, 4, 7, 8, 11, 12, 15, 16, 19, 20]); // 4-4-2 ilk on bir
export const OFFICIAL = { maxOvr: 90, startFloor: 40, candidates: 6, label: 'competitive-official' } as const;
export interface OfficialSquad { v: 1; uid: number; label: typeof OFFICIAL.label; source: 'server-xp'; baseRating: number; createdAt: number; rev: number; rp: number; seq: number; players: S.Player[]; devs: number; bought: string[]; boughtWeek: number }
export const devCost = (ovr: number) => 20 + Math.max(0, ovr - 50) * 4;
export const buyCost = (ovr: number) => 30 + Math.max(0, ovr - 50) * 5;
const key = (uid: number) => `osq:${uid}`;
const nat = (rng: S.Rng) => rng.pick(['TR', 'GB', 'DE', 'ES', 'BR', 'FR', 'IT', 'NL', 'AR', 'PT'] as string[]);
const gen = (seed: string, pos: S.Position, ovr: number, index: number, id: string): S.Player => { const rng = S.createRng(seed); const p = S.generatePlayer(rng.fork('p'), { gender: 'M', nationality: nat(rng), position: pos, ovr, index } as any); p.id = id; p.fitness = 100; return p; };

export class OfficialSquads {
  constructor(private store: Store, private now: () => number, private xpOf: (uid: number) => Promise<number>) {}
  private week() { return S.weekKey(this.now()); }
  /** İlk erişimde bir kez, sunucu XP'sinden üretilir ve kalıcılaştırılır. */
  async get(uid: number): Promise<OfficialSquad> {
    const ex = (await this.store.kvGet(key(uid))) as OfficialSquad | undefined; if (ex) return ex;
    const xp = await this.xpOf(uid); const base = 55 + Math.min(20, Math.floor(xp / 100));
    const players = POS.map((pos, i) => gen(`osq:${uid}:${i}`, pos, STARTERS.has(i) ? base : base - 6, i, `O${uid}-${i}`));
    const sq: OfficialSquad = { v: 1, uid, label: OFFICIAL.label, source: 'server-xp', baseRating: base, createdAt: this.now(), rev: 1, rp: 0, seq: POS.length, players, devs: 0, bought: [], boughtWeek: this.week() };
    const ok = await this.store.kvPutIfAbsent(key(uid), sq); return ok ? sq : ((await this.store.kvGet(key(uid))) as OfficialSquad);
  }
  /** Simülasyon oyuncusu (gerçek hesap değildir; negatif kimlik): verilen dereceyle kalıcı kadro. */
  async seedSim(uid: number, base: number): Promise<OfficialSquad> {
    const ex = (await this.store.kvGet(key(uid))) as OfficialSquad | undefined; if (ex) return ex;
    const players = POS.map((pos, i) => gen(`osq:${uid}:${i}`, pos, STARTERS.has(i) ? base : base - 6, i, `O${uid}-${i}`));
    const sq: OfficialSquad = { v: 1, uid, label: OFFICIAL.label, source: 'server-xp', baseRating: base, createdAt: this.now(), rev: 1, rp: 0, seq: POS.length, players, devs: 0, bought: [], boughtWeek: this.week() };
    await this.store.kvPutIfAbsent(key(uid), sq); return ((await this.store.kvGet(key(uid))) as OfficialSquad);
  }
  /** Resmi takım derecesi: en iyi 11 oyuncunun ovr ortalaması. */
  rating(sq: OfficialSquad) { const t = [...sq.players].sort((a, b) => b.ovr - a.ovr).slice(0, 11); return Math.round(t.reduce((x, p) => x + p.ovr, 0) / t.length); }
  async credit(uid: number, rp: number, ref: string): Promise<void> {
    if (rp <= 0) return; await this.get(uid); const ek = `evt:osq:${uid}:${ref}`; if (!(await this.store.kvPutIfAbsent(ek, { at: this.now(), rp }))) return;
    await this.store.kvUpdate(key(uid), (v: any) => ({ ...v, rp: v.rp + rp, rev: v.rev + 1 }));
  }
  /** Haftalık aday havuzu: (uid, hafta, sıra) ile deterministik; yeniden yükleyerek zar atılamaz. */
  async candidates(uid: number): Promise<{ id: string; name: string; position: S.Position; ovr: number; age: number; cost: number; portrait: any }[]> {
    const sq = await this.get(uid); const w = this.week(); const bought = sq.boughtWeek === w ? sq.bought : [];
    return Array.from({ length: OFFICIAL.candidates }, (_, i) => { const rng = S.createRng(`osqc:${uid}:${w}:${i}`); const pos = POS[Math.floor(rng.next() * POS.length) % POS.length]; const ovr = Math.max(OFFICIAL.startFloor, Math.min(80, sq.baseRating - 2 + Math.floor(rng.next() * 14))); const id = `C${uid}-${w}-${i}`; const p = gen(`osqc:${uid}:${w}:${i}:p`, pos, ovr, i, id); return { id, name: p.name, position: p.position, ovr: p.ovr, age: p.age, cost: buyCost(p.ovr), portrait: (p as any).portrait }; }).filter((c) => !bought.includes(c.id));
  }
  async develop(uid: number, playerId: string): Promise<{ ok: true; squad: OfficialSquad } | Err> {
    await this.get(uid); let err: string | null = null;
    const r = await this.store.kvUpdate(key(uid), (v: any) => { const i = v.players.findIndex((p: S.Player) => p.id === playerId); if (i < 0) { err = 'not_found'; return v; } const p = v.players[i]; if (p.ovr >= OFFICIAL.maxOvr) { err = 'max_level'; return v; } const c = devCost(p.ovr); if (v.rp < c) { err = 'need_rp'; return v; }
      const np = gen(`osq:${uid}:${p.id}:d${p.ovr + 1}`, p.position, p.ovr + 1, i, p.id); const keep = { name: p.name, age: p.age, nationality: p.nationality, portrait: (p as any).portrait, id: p.id, heightCm: p.heightCm, weightKg: p.weightKg, foot: p.foot, weakFoot: p.weakFoot };
      const players = v.players.slice(); players[i] = { ...np, ...keep } as S.Player; return { ...v, players, rp: v.rp - c, devs: v.devs + 1, rev: v.rev + 1 }; });
    return err ? { error: err } : { ok: true, squad: r as OfficialSquad };
  }
  /** Transfer: aday havuzundan oyuncu alınır, kadrodan bir oyuncu çıkar (aynı mevki dışında da olabilir; yeni kimlik/portre kalıcıdır). */
  async transfer(uid: number, outId: string, candId: string): Promise<{ ok: true; squad: OfficialSquad } | Err> {
    const cands = await this.candidates(uid); const c = cands.find((x) => x.id === candId); if (!c) return { error: 'candidate_gone' }; let err: string | null = null; const w = this.week();
    const r = await this.store.kvUpdate(key(uid), (v: any) => { const i = v.players.findIndex((p: S.Player) => p.id === outId); if (i < 0) { err = 'not_found'; return v; } if (v.rp < c.cost) { err = 'need_rp'; return v; }
      const bought = v.boughtWeek === w ? v.bought : []; if (bought.includes(candId)) { err = 'candidate_gone'; return v; }
      const idx = Number(candId.split('-').pop()); const np = gen(`osqc:${uid}:${w}:${idx}:p`, c.position, c.ovr, idx, `O${uid}-${v.seq}`); const players = v.players.slice(); players[i] = np; return { ...v, players, rp: v.rp - c.cost, seq: v.seq + 1, bought: [...bought, candId], boughtWeek: w, rev: v.rev + 1 }; });
    return err ? { error: err } : { ok: true, squad: r as OfficialSquad };
  }
  pub(sq: OfficialSquad) { return { label: sq.label, source: sq.source, rev: sq.rev, rp: sq.rp, rating: this.rating(sq), devs: sq.devs, players: sq.players.map((p) => ({ id: p.id, name: p.name, position: p.position, ovr: p.ovr, age: p.age, nationality: p.nationality, portrait: (p as any).portrait, starter: false, devCost: p.ovr >= OFFICIAL.maxOvr ? null : devCost(p.ovr) })) }; }
}
