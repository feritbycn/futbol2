// Aşama 91: simülasyon (AI) klanlara GERÇEK başvuru. Simülasyon klanlar aiRivals verisinden gelir (sıralama/Keşfet/giriş ekranı aynı kaynak).
// Başvuru sunucuda doğrulanır; 10–20 dk değişken gecikmeyle değerlendirilir; kabulde klan GERÇEK bir klana dönüştürülür (kimlik: ad/TAG/açıklama) ve başvuran üye olur.
// Not: simülasyon üyeler gerçek hesap değildir; dönüştürülen klanda başvuran ilk gerçek üyedir. Simülasyon altın/ödül/savaş ödülü üretmez.
import { weekKey } from '@fi/shared';
import type { Store } from './store';
import type { AiRivals, Rival } from './aiRivals';
import type { ClanService } from './clan';
import { aiScore, hashString } from '@fi/shared';
import { weekStartMs } from './aiRivals';

export interface SimClanCfg { version: number; intake: boolean; showDiscover: boolean; minMin: number; maxMin: number; welcomeAnim: boolean; notifAccept: boolean; notifReject: boolean; welcomeTitle: string; welcomeText: string; autoWar: boolean; autoWarMinMin: number; autoWarMaxMin: number; autoWarSize: 0 | 5 | 10; autoWarPerDay: number; autoSelectReal: boolean }
export const SIMCLAN_DEFAULTS: SimClanCfg = { version: 1, intake: true, showDiscover: true, minMin: 10, maxMin: 20, welcomeAnim: true, notifAccept: true, notifReject: true, autoWar: true, autoWarMinMin: 10, autoWarMaxMin: 30, autoWarSize: 0, autoWarPerDay: 8, autoSelectReal: true, welcomeTitle: 'Klanımıza Hoş Geldin!', welcomeText: '{name} klanına yaptığın başvuru kabul edildi. Artık klanımızın bir üyesisin. Birlikte yeni zaferlere!' };
export interface SimApp { id: string; uid: number; sid: string; name: string; tag: string; logo: string; note: string; at: number; decideAt: number; status: 'pending' | 'accepted' | 'rejected' | 'cancelled'; reason?: string; decidedAt?: number; clanId?: number; seen?: boolean }
const DESCS = ['Disiplinli ve düzenli oynayan, sezonu üst sıralarda bitirmeyi hedefleyen bir topluluk.', 'Gençlere fırsat veren, birlikte gelişmeyi önemseyen samimi bir klan.', 'Savaş ve turnuva odaklı, aktif üyeler arıyoruz.', 'Rahat atmosferli, her seviyeden menajere açık bir aile.', 'Haftalık sıralamada ilk 10 hedefli, rekabetçi bir kadro.', 'Transfer ve ekonomi stratejisini paylaşan, birbirine destek olan bir klan.', 'Sakin ama istikrarlı; her hafta düzenli katkı bekleriz.', 'Yeni başlayanlara rehberlik eden, sabırlı bir klan.', 'Sahada ve kasada dengeli ilerleyen, hedefi kupa olan bir takım.', 'Taktik tartışmalarını seven, analizci menajerlerin yuvası.'];
const MINLV = [1, 1, 2, 3, 5, 8];
export interface SimItem { id: string; sid: string; sim: true; name: string; tag: string; crest: string; logo: string; desc: string; level: number; memberCount: number; cap: number; full: boolean; joinMode: 'approval'; minLevel: number; points: number; wins: number; trophies: number; treasury: number; warW: number; warL: number; applied: boolean; mine: false }
export class SimClans {
  /** Haftalık puan: genel sıralamayla aynı kaynak (tamamlanan savaşlar). */
  score?: (n: number) => Promise<number>;
  stats?: import('./clanStats').ClanStats; audit?: (e: any) => void; notify?: (uid: number, key: string, tpl: 'simClanOk' | 'simClanNo', params: Record<string, string>) => Promise<void> | void; private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private airv: AiRivals, private clans: ClanService, private now: () => number = Date.now) {}
  private lock<T>(fn: () => Promise<T>): Promise<T> { const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; }
  async cfg(): Promise<SimClanCfg> { return { ...SIMCLAN_DEFAULTS, ...(((await this.store.kvGet('simclan:cfg')) as Partial<SimClanCfg>) || {}) }; }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: SimClanCfg } | { ok: false; err: string }> {
    if (!p?.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const b = await this.cfg(); const n = { ...b };
    for (const k of ['intake', 'showDiscover', 'welcomeAnim', 'notifAccept', 'notifReject', 'autoWar', 'autoSelectReal'] as const) if (p[k] !== undefined) { if (typeof p[k] !== 'boolean') return { ok: false, err: `invalid:${k}` }; n[k] = p[k]; }
    for (const k of ['minMin', 'maxMin', 'autoWarMinMin', 'autoWarMaxMin'] as const) if (p[k] !== undefined) { if (!Number.isInteger(p[k]) || p[k] < 1 || p[k] > 1440) return { ok: false, err: `invalid:${k}` }; n[k] = p[k]; } if (n.minMin > n.maxMin || n.autoWarMinMin > n.autoWarMaxMin) return { ok: false, err: 'invalid:range' };
    if (p.autoWarSize !== undefined) { if (![0, 5, 10].includes(p.autoWarSize)) return { ok: false, err: 'invalid:autoWarSize' }; n.autoWarSize = p.autoWarSize; } if (p.autoWarPerDay !== undefined) { if (!Number.isInteger(p.autoWarPerDay) || p.autoWarPerDay < 1 || p.autoWarPerDay > 50) return { ok: false, err: 'invalid:autoWarPerDay' }; n.autoWarPerDay = p.autoWarPerDay; }
    for (const k of ['welcomeTitle', 'welcomeText'] as const) if (p[k] !== undefined) { const v = String(p[k]).trim(); if (v.length < 3 || v.length > 200) return { ok: false, err: `invalid:${k}` }; n[k] = v; }
    n.version = b.version + 1; await this.store.kvPut('simclan:cfg', n); this.audit?.({ method: 'GAME', path: 'simclan.cfg', admin: by, before: b, after: n, reason: String(p.reason).slice(0, 200), status: 200 }); return { ok: true, cfg: n };
  }
  async ovr(sid: string): Promise<{ desc?: string; minLevel?: number; off?: boolean }> { return ((await this.store.kvGet(`simclan:ovr:${sid}`)) as any) || {}; }
  async setOvr(sid: string, p: { desc?: string; minLevel?: number }, reason: unknown, by: string): Promise<{ ok: true } | { ok: false; err: string }> {
    if (String(reason || '').trim().length < 3) return { ok: false, err: 'reason_required' }; const cur = await this.ovr(sid); const n = { ...cur };
    if (p.desc !== undefined) { const d = String(p.desc).trim(); if (d.length > 200) return { ok: false, err: 'invalid:desc' }; n.desc = d || undefined; } if (p.minLevel !== undefined) { if (!Number.isInteger(p.minLevel) || p.minLevel < 1 || p.minLevel > 50) return { ok: false, err: 'invalid:minLevel' }; n.minLevel = p.minLevel; }
    await this.store.kvPut(`simclan:ovr:${sid}`, n); this.audit?.({ method: 'GAME', path: 'simclan.ovr', admin: by, target: sid, before: cur, after: n, reason: String(reason).slice(0, 200), status: 200 }); return { ok: true };
  }
  private async active(): Promise<boolean> { return (await this.airv.cfg()).aiActive !== false; }
  /** Tutarlı (aynı tohum → aynı) simülasyon klan ayrıntıları; açıklama/koşul yönetici düzenlemesiyle ezilebilir. */
  private async shape(r: Rival, wk: number, frac: number, ac: any, uid: number, pending: Set<string>, realNames: Set<string>): Promise<SimItem | null> {
    if (r.off || realNames.has(r.name.toLowerCase())) return null; const h = hashString(`sc:${r.sid}`); const o = await this.ovr(r.sid); const mem = this.stats ? await this.stats.simMem(r.sid) : undefined; const cap = mem ? mem.cap : 20 + (h % 11); const mc = mem ? mem.n : Math.max(3, Math.min(cap - 1, Math.round(cap * (0.45 + ((h >>> 5) % 40) / 100))));
    const sn = Number(r.sid.replace(/\D/g, '')); const sw = (await this.store.kvGet(`simwar:${sn}`)) as any; const swk = (await this.store.kvGet(`simwarw:${sn}:${weekKey(this.now())}`)) as any;
    const real0 = this.score ? await this.score(sn) : null; const tr = (await this.store.kvGet(`simtreas:${sn}`)) as { bal: number; podium?: number } | undefined; const pts = real0 ?? Math.round(aiScore(`${r.sid}:${wk}`, r.profile, ac.scoreRanges[r.profile], frac)); return { id: `sim:${r.sid}`, sid: r.sid, sim: true, name: r.name, tag: r.tag || 'SIM', crest: '', logo: r.logo, desc: o.desc || r.desc && r.desc !== 'Simülasyon klanı' ? (o.desc || r.desc!) : DESCS[(h >>> 3) % DESCS.length], level: r.level, memberCount: mc, cap, full: mc >= cap, joinMode: 'approval', minLevel: o.minLevel ?? MINLV[(h >>> 9) % MINLV.length], points: real0 !== null ? pts : pts + (swk?.pts || 0) * 20, wins: sw?.w || 0, trophies: tr?.podium || 0, treasury: (500_000 + (h >>> 4) % 9_000_000) + (tr?.bal || 0), warW: sw?.w || 0, warL: sw?.l || 0, applied: pending.has(r.sid), mine: false };
  }
  async list(uid: number): Promise<SimItem[]> {
    const c = await this.cfg(); const ac = await this.airv.cfg(); if (ac.aiActive === false || !ac.showClan || !c.showDiscover) return []; const g = await this.airv.group('clan'); const frac = (this.now() - weekStartMs(g.wk)) / (7 * 86_400_000);
    const real = new Set((await this.clans.listClans()).map((x: any) => String(x.name).toLowerCase())); const pend = new Set((await this.mine(uid)).filter((a) => a.status === 'pending').map((a) => a.sid)); if (this.stats) await this.stats.ensureSim(g.rivals.filter((r) => !r.off).map((r) => r.sid)); const out: SimItem[] = [];
    for (const r of g.rivals) { const s = await this.shape(r, g.wk, frac, ac, uid, pend, real); if (s) out.push(s); } return out;
  }
  /** Savaş sistemi için tüm güncel yapay zekâ klanları ("Keşfet'te göster" ayarından bağımsız). */
  async all(): Promise<SimItem[]> {
    const ac = await this.airv.cfg(); if (ac.aiActive === false) return []; const g = await this.airv.group('clan'); const real = new Set((await this.clans.listClans()).map((x: any) => String(x.name).toLowerCase())); if (this.stats) await this.stats.ensureSim(g.rivals.filter((r) => !r.off).map((r) => r.sid)); const out: SimItem[] = [];
    for (const r of g.rivals) { const s = await this.shape(r, g.wk, 0, ac, 0, new Set(), real); if (s) out.push(s); } return out;
  }
  async get(sid: string, uid: number): Promise<SimItem | null> { return (await this.list(uid)).find((x) => x.sid === sid) || null; }
  async mine(uid: number): Promise<SimApp[]> { return (((await this.store.kvGet(`simapp:u:${uid}`)) as SimApp[]) || []).slice().sort((a, b) => b.at - a.at); }
  private async put(uid: number, fn: (l: SimApp[]) => SimApp[] | undefined) { await this.store.kvUpdate<SimApp[]>(`simapp:u:${uid}`, (cur) => fn(cur || [])); await this.store.kvUpdate<string[]>('simapp:users', (cur) => { const l = cur || []; return l.includes(String(uid)) ? undefined : [...l, String(uid)]; }); }
  async apply(uid: number, uname: string, sid: string, note: unknown): Promise<{ ok: true; app: SimApp } | { error: string }> {
    const c = await this.cfg(); if (!c.intake || !(await this.active())) return { error: 'intake_off' }; const n = String(note ?? '').trim().slice(0, 200);
    return this.lock(async () => {
      if (await this.clans.clanIdOf(uid)) return { error: 'already_in_clan' }; const sim = await this.get(sid, uid); if (!sim) return { error: 'not_found' }; if (sim.full) return { error: 'full' };
      const lvl = ((await this.store.kvGet(`level:${uid}`)) as number | undefined) ?? 1; if (lvl < sim.minLevel) return { error: 'level_low' };
      if ((await this.mine(uid)).some((a) => a.status === 'pending')) return { error: 'already_pending' }; const real = await this.clans.myApplications(uid).catch(() => [] as any[]); if (real.some((a: any) => a.status === 'pending')) return { error: 'already_pending' };
      const t = this.now(); const span = Math.max(0, c.maxMin - c.minMin); const mins = c.minMin + (span ? hashString(`${uid}:${sid}:${t}`) % (span + 1) : 0);
      const app: SimApp = { id: `SA${t.toString(36)}${hashString(`${uid}${sid}`).toString(36).slice(0, 4)}`, uid, sid, name: sim.name, tag: sim.tag, logo: sim.logo, note: n, at: t, decideAt: t + mins * 60_000, status: 'pending' }; await this.put(uid, (l) => [...l, app]); return { ok: true as const, app };
    });
  }
  async cancel(uid: number, id: string): Promise<{ ok: true } | { error: string }> { let r = 'none' as 'none' | 'ok' | 'state'; await this.put(uid, (l) => { const a = l.find((x) => x.id === id); if (!a) return undefined; if (a.status !== 'pending') { r = 'state'; return undefined; } a.status = 'cancelled'; a.reason = 'Başvuru geri çekildi'; a.decidedAt = this.now(); r = 'ok'; return l; }); return r === 'ok' ? { ok: true } : { error: r === 'state' ? 'not_pending' : 'not_found' }; }
  private async decide(a: SimApp, uname: string): Promise<{ status: 'accepted' | 'rejected' | 'cancelled'; reason?: string; clanId?: number }> {
    if (!(await this.active())) return { status: 'cancelled', reason: 'Simülasyon klan sistemi kapatıldı; başvuru iptal edildi.' }; const c = await this.cfg(); if (!c.intake) return { status: 'rejected', reason: 'Klan şu anda yeni üye almıyor.' };
    if (await this.clans.clanIdOf(a.uid)) return { status: 'rejected', reason: 'Zaten bir klana üyesin.' }; const sim = await this.get(a.sid, a.uid);
    if (!sim) { const real = (await this.clans.listClans()).find((x: any) => String(x.name).toLowerCase() === a.name.toLowerCase()); return { status: 'rejected', reason: real ? 'Bu klan artık gerçek bir klan; klan listesinden yeniden başvurabilirsin.' : 'Klan artık mevcut değil.' }; }
    if (sim.full) return { status: 'rejected', reason: 'Klan kontenjanı doldu.' }; const lvl = ((await this.store.kvGet(`level:${a.uid}`)) as number | undefined) ?? 1; if (lvl < sim.minLevel) return { status: 'rejected', reason: `Katılım koşulu karşılanmadı: en az ${sim.minLevel}. seviye gerekir.` };
    const r: any = await this.clans.createClan(a.uid, uname, { name: sim.name, tag: sim.tag, desc: sim.desc, crest: /^[a-z0-9_]{1,40}$/i.test(sim.logo || '') ? `ai:${sim.logo}` : 'c01', joinMode: 'approval' }); if (r && r.error) return { status: 'rejected', reason: r.error === 'switch_cooldown' ? 'Klan değiştirme bekleme süren dolmadı.' : r.error === 'tag_taken' || r.error === 'name_taken' ? 'Klan kimliği başka bir klan tarafından kullanılıyor.' : 'Katılım şu anda tamamlanamadı.' };
    await this.store.kvPut(`simclan:real:${(r as any).id}`, { sid: a.sid, logo: sim.logo, at: this.now() }); return { status: 'accepted', clanId: (r as any).id };
  }
  /** Süresi dolan bekleyen başvuruları karara bağlar (tek kullanıcı veya tümü). Atomik: bir başvuru yalnız bir kez karara bağlanır. */
  async settle(uid?: number): Promise<number> {
    const users = uid ? [String(uid)] : (((await this.store.kvGet('simapp:users')) as string[]) || []); let n = 0; const t = this.now();
    for (const u of users) { const due = (await this.mine(Number(u))).filter((a) => a.status === 'pending' && (a.decideAt <= t || false)); const off = !(await this.active()); const todo = off ? (await this.mine(Number(u))).filter((a) => a.status === 'pending') : due;
      for (const a of todo) { let take = false; await this.put(Number(u), (l) => { const x = l.find((y) => y.id === a.id); if (!x || x.status !== 'pending') return undefined; x.decidedAt = t; (x as any).locked = true; take = true; return l; }); if (!take) continue;
        const d = await this.decide(a, (await this.clans.names?.name(a.uid, '')) || `Menajer${a.uid}`).catch((): { status: 'accepted' | 'rejected' | 'cancelled'; reason?: string; clanId?: number } => ({ status: 'rejected', reason: 'Başvuru işlenemedi.' }));
        await this.put(Number(u), (l) => { const x = l.find((y) => y.id === a.id); if (!x) return undefined; x.status = d.status; x.reason = d.reason; x.clanId = d.clanId; delete (x as any).locked; return l; }); n++;
        this.audit?.({ method: 'GAME', path: 'simclan.decide', admin: 'system', target: String(a.uid), after: { id: a.id, sid: a.sid, status: d.status }, status: 200 });
        const cf = await this.cfg(); if (d.status === 'accepted' && cf.notifAccept) await this.notify?.(a.uid, `simok:${a.id}`, 'simClanOk', { name: a.name })?.catch?.(() => undefined); if (d.status !== 'accepted' && cf.notifReject) await this.notify?.(a.uid, `simno:${a.id}`, 'simClanNo', { name: a.name, reason: d.reason || '' })?.catch?.(() => undefined); }
    }
    return n;
  }
  /** Oyuncuya gösterilecek henüz görülmemiş "hoş geldin" kayıtları. */
  async welcome(uid: number) { const c = await this.cfg(); return { anim: c.welcomeAnim, title: c.welcomeTitle, items: (await this.mine(uid)).filter((a) => a.status === 'accepted' && !a.seen).map((a) => ({ id: a.id, name: a.name, tag: a.tag, logo: a.logo, clanId: a.clanId, text: c.welcomeText.replace('{name}', a.name) })) }; }
  async ackWelcome(uid: number, id: string) { await this.put(uid, (l) => { const a = l.find((x) => x.id === id); if (!a || a.seen) return undefined; a.seen = true; return l; }); return { ok: true as const }; }
  async track() { const users = ((await this.store.kvGet('simapp:users')) as string[]) || []; const all: SimApp[] = []; for (const u of users) all.push(...(await this.mine(Number(u)))); return { total: all.length, pending: all.filter((a) => a.status === 'pending').length, accepted: all.filter((a) => a.status === 'accepted').length, rejected: all.filter((a) => a.status === 'rejected').length, cancelled: all.filter((a) => a.status === 'cancelled').length, list: all.sort((a, b) => b.at - a.at).slice(0, 200) }; }
}
