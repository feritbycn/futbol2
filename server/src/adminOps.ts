// Yönetim operasyonları: oyuncu profili/telemetri, yedek-geri yükleme, yönerge (directive) kuyruğu, şüpheli kayıtlar, cihaz taşıma, yasaklı kelime.
// DÜRÜST SINIR: oyun ilerlemesi (TL/elmas/seviye/eşya) cihazdadır. Sunucu, istemcinin gönderdiği özeti ve yedeği saklar; yönetici düzenlemesi "yönerge" olarak
// kuyruğa girer ve oyun bir sonraki açılışta/girişte uygular (idempotent, id ile). Sunucu-otoriter değerler (seviye kaydı, defter, klan, satın alma) doğrudan değişir.
import { explainApi, explainAdmin, explainAuth, explainSuspect, explainEco, explainPlayerApi, type Explained, enrichRow, istRange, stripRaw, isBackground } from './logExplain';
import type { Store } from './store';
import { setBannedWords } from './chatSafety';
import * as S from '@fi/shared';

export interface OpsCfg {
  maxGainMoney: number; maxGainDiamond: number; maxGainGold: number; maxLevelJump: number; maxMoneyAbs: number; maxDiamondAbs: number; /** kaydı olmayan (görev, başarım) elmas için günlük kabul sınırı */ maxDiaDay: number;
  keepDaily: number; keepIntraday: number; backupMinGapMs: number; enforceClanLevel: boolean; clanMinLevel: number; allowedSigs: string[]; maxClockSkewMs: number;
}
export const DEFAULT_OPS: OpsCfg = { maxGainMoney: 5_000_000, maxGainDiamond: 5_000, maxGainGold: 3_000, maxLevelJump: 3, maxMoneyAbs: 50_000_000_000, maxDiamondAbs: 100_000_000, maxDiaDay: 1_000, keepDaily: 30, keepIntraday: 6, backupMinGapMs: 3 * 60_000, enforceClanLevel: true, clanMinLevel: 5, allowedSigs: [], maxClockSkewMs: 300_000 };
export interface SyncIn { deviceId?: string; appVersion?: string; platform?: string; username?: string; club?: string; money?: number; diamonds?: number; gold?: number; level?: number; xp?: number; seasonDay?: number; players?: number; flags?: string[]; model?: string; earn?: Record<string, number>; skewMs?: number; clockJumps?: number; /** V4.3.257: bu aralıkta elmas nereye harcandı (yalnız günlük açıklaması) */ spent?: Record<string, number> }
/** Günlük için defter özeti: son görülen satır ve henüz açıklanmamış net tutarlar. */
interface LogWhy { career: number; last: number; m: Record<string, number> }
export interface Profile extends SyncIn { uid: number; at: number; firstSeen: number }
import { isLegitSrc, type DonBank } from './donSrc';
import { applySync as trustSync, adminTrustPatch } from './trust';
export interface EconEv { at: number; k: 'money' | 'diamond' | 'gold' | 'level'; d: number; from: number; to: number; src?: string }
export interface LogRow { at: number; uid: number; username?: string; cat: string; dir: '' | 'in' | 'out'; title: string; detail?: string; amount?: number; ex?: Explained }
export interface Suspect { id: string; uid: number; kind: string; detail: string; delta?: number; at: number; status: 'open' | 'clean' | 'confirmed'; note?: string; by?: string; /** V4.3.248: gerçek tespit ayrıntısı (yalnız yönetim panelinde görünür) */ sec?: SecInfo; /** 'false': yanlış tespit */ mark?: 'safe' | 'false'; log?: { at: number; by: string; to: string; note?: string }[] }
export interface SecInfo { op: string; product?: string; server?: number | string; client?: number | string; diff?: number; tx?: string; src?: string; reason: string; risk: 'low' | 'medium' | 'high' | 'critical'; result: 'blocked' | 'review' | 'safe'; /** karantinaya alınan tutar */ q?: number; cur?: 'diamond' | 'money'; play?: string; /** maskeli */ token?: string; pid?: string; team?: string; user?: string; device?: string; app?: string; platform?: string; test?: boolean; flags?: string[]; integ?: string; n: number; last: number }
export type SecIn = Omit<SecInfo, 'n' | 'last'> & { uid: number; kind: string; /** aynı günkü tekrarları birleştiren anahtar */ dk?: string };
export const maskToken = (t: string) => (t.length > 14 ? `${t.slice(0, 6)}…${t.slice(-4)}` : '••••');
export interface BanInfo { until: number | null; reason: string; by: string; at: number; note?: string; caseNo?: string; category?: string }
export type DirType = 'patch' | 'restore' | 'message' | 'backup';
export interface Directive { id: string; type: DirType; params: any; reason: string; by: string; at: number; status: 'pending' | 'applied' | 'failed'; appliedAt?: number; result?: string }
const pad = (n: number, w = 6) => String(n).padStart(w, '0');
const day = (t: number) => new Date(t + 3 * 3_600_000).toISOString().slice(0, 10); // İstanbul günü
const num = (v: unknown, max = 1e15) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? Math.floor(v) : undefined);
const n0q = (v: any) => (typeof v?.quar === 'number' ? v.quar : 0);
export const DEFAULT_WORDS: string[] = [];

export class PlayerOps {
  private chain: Promise<unknown> = Promise.resolve();
  /** Aşama 14: para birimi geçişi zamanı; öncesindeki olaylar eski etiketiyle (TL) kalır. */
  curSince?: () => Promise<number>;
  /** V4.3.56: klan servisi bağlantısı (app.ts): kaynağın klan üyeliği/başkanlığını hedefe aktarır. */
  /** V4.3.247: akıllı kazanç doğrulama (app.ts bağlar). */
  earn?: import('./earnings').Earnings;
  clanHook?: (from: number, to: number, by: string, reason: string, toName: string) => Promise<{ note?: string; info?: any } | undefined>;
  constructor(private store: Store, private now: () => number = Date.now) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { if (this.store.withLock) return this.store.withLock('ops', f); const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; } /* V4.3.125: süreçler arası kilit */
  async cfg(): Promise<OpsCfg> { return { ...DEFAULT_OPS, ...(((await this.store.kvGet('ops:cfg')) as Partial<OpsCfg>) || {}) }; }
  async setCfg(p: Partial<OpsCfg>) { const c = await this.cfg(); const n: OpsCfg = { ...c }; for (const k of Object.keys(DEFAULT_OPS) as (keyof OpsCfg)[]) { const v = (p as any)[k]; if (v === undefined) continue; if (Array.isArray(DEFAULT_OPS[k])) (n as any)[k] = (Array.isArray(v) ? v : []).map((x: unknown) => String(x).toLowerCase().replace(/[^a-f0-9]/g, '').slice(0, 16)).filter(Boolean).slice(0, 10); else if (typeof DEFAULT_OPS[k] === 'boolean') (n as any)[k] = !!v; else if (typeof v === 'number' && Number.isFinite(v) && v >= 0) (n as any)[k] = Math.floor(v); } await this.store.kvPut('ops:cfg', n); return n; }

  // ---------- İstemci → sunucu ----------
  /** Profil özeti: son durum + günlük geçmiş + cihaz/isim geçmişi + anormal artış tespiti. */
  async sync(uid: number, ip: string | undefined, p: SyncIn): Promise<{ ok: true; flagged: number } | { error: string }> {
    return this.lock(async () => {
      const t = this.now(); const cfg = await this.cfg(); const prev = (await this.store.kvGet(`prof:${uid}`)) as Profile | undefined;
      const money = num(p.money), diamonds = num(p.diamonds), gold = num(p.gold), level = num(p.level, 1000), xp = num(p.xp);
      const dev = typeof p.deviceId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(p.deviceId) ? p.deviceId : undefined;
      const cur: Profile = { uid, at: t, firstSeen: prev?.firstSeen ?? t, deviceId: dev ?? prev?.deviceId, appVersion: String(p.appVersion || '').slice(0, 20), platform: String(p.platform || '').slice(0, 12), model: String(p.model || '').replace(/[<>]/g, '').slice(0, 60) || prev?.model, username: String(p.username || '').slice(0, 40) || prev?.username, club: String(p.club || '').slice(0, 40) || prev?.club, money: money ?? prev?.money, diamonds: diamonds ?? prev?.diamonds, gold, level, xp, skewMs: Number.isFinite(Number(p.skewMs)) ? Math.round(Number(p.skewMs)) : undefined, clockJumps: Number(p.clockJumps) > 0 ? Math.min(1e6, Math.round(Number(p.clockJumps))) : undefined, seasonDay: num(p.seasonDay, 100000), players: num(p.players, 1000), flags: (Array.isArray(p.flags) ? p.flags : []).filter((x) => typeof x === 'string').map((x) => x.slice(0, 30)).slice(0, 8), earn: sanitizeEarn(p.earn) };
      let flagged = 0; const sus = async (kind: string, detail: string, delta?: number) => { flagged++; await this.addSuspect({ uid, kind, detail, delta }); };
      /* V4.3.247: finans defteri incelenen oyuncuda artışın kararı defter değerlendirmesinde verilir (yalnız tutar yüzünden şüpheli sayılmaz). Defter 30 dk'dır gelmiyorsa eski uyarılar aynen çalışır; para her durumda karantinadadır. */
      const evAt = this.earn ? await this.earn.hasEvidence(uid) : 0; const wait = evAt > 0 ? (((await this.store.kvGet(`earnwait:${uid}`)) as number | undefined) ?? 0) : 0; let defer = evAt > 0 && (wait === 0 || t - wait < 30 * 60_000);
      if (prev) {
        const dm = (money ?? 0) - (prev.money ?? 0), dd = (diamonds ?? 0) - (prev.diamonds ?? 0), dg = (gold ?? 0) - (prev.gold ?? 0), dl = (level ?? 0) - (prev.level ?? 0);
        if (prev.money !== undefined && money !== undefined && dm > cfg.maxGainMoney && !defer && money - (Number(((await this.store.kvGet(`trust:${uid}`)) as any)?.money) || 0) > cfg.maxGainMoney) /* yönetim hediyesi gibi sunucunun kendi yatırdığı tutar sıçrama sayılmaz */ await sus('money_jump', `Para ${prev.money} → ${money} (son eşitlemeden bu yana +${dm}; üst sınır ${cfg.maxGainMoney})`, dm);
        if (!this.audit && prev.diamonds !== undefined && diamonds !== undefined && dd > cfg.maxGainDiamond) await sus('diamond_jump', `Elmas ${prev.diamonds} → ${diamonds} (+${dd}; üst sınır ${cfg.maxGainDiamond})`, dd);
        if (prev.gold !== undefined && gold !== undefined && dg > cfg.maxGainGold) await sus('gold_jump', `Altın ${prev.gold} → ${gold} (+${dg}; üst sınır ${cfg.maxGainGold})`, dg);
        if (prev.level !== undefined && level !== undefined && dl > cfg.maxLevelJump && !(await this.givenXp(uid, prev.at, level))) await sus('level_jump', `Seviye ${prev.level} → ${level} (+${dl}; üst sınır ${cfg.maxLevelJump})`, dl);
      }
      let held = 0; if (this.audit && diamonds !== undefined) { if ((await this.audit.sync(uid, diamonds, prev)) > 0) flagged++; held = n0q(await this.store.kvGet(`diaudit:${uid}`)); } /* V4.3.248: miktara değil, sunucudaki karşılığına bakılır */
      if (prev) { const ev: EconEv[] = []; const top = Object.entries(cur.earn || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k}:${v}`).join(', ');
        for (const [k, a, b] of [['money', prev.money, money], ['diamond', prev.diamonds, diamonds], ['gold', prev.gold, gold], ['level', prev.level, level]] as const) if (a !== undefined && b !== undefined && a !== b) ev.push({ at: t, k, d: b - a, from: a, to: b, src: k === 'money' ? (await this.takeWhy(uid, b - a)) || (b > a ? top || undefined : undefined) : k === 'diamond' && b < a ? spentSrc(p.spent) : b > a ? top || undefined : undefined });
        if (ev.length) await this.store.kvUpdate<EconEv[]>(`elog:${uid}`, (c) => [...(c || []), ...ev].slice(-400)); }
      let gainOk = 0; /* bağış havuzu yalnız sunucunun kabul ettiği (karantinasız) artış kadar büyüyebilir */
      if (money !== undefined) { /* V4.3.125: istemci bakiyesi doğrulanmadan harcanamaz — sınırlı izin, fazlası karantina + yönetici güvenlik kaydı */ const open = (await this.store.kvList('susp:')).filter((x) => x.value?.uid === uid && x.value?.status !== 'clean' && x.value?.kind === 'money_jump').reduce((a, x) => a + Math.max(0, Number(x.value.delta) || 0), 0); const tr = await trustSync(this.store, uid, money, prev, t, open, { maxGainPerSync: cfg.maxGainMoney, maxGainPerDay: cfg.maxGainMoney * 20 }); gainOk = tr.gainAccepted; if (evAt > 0) { if (tr.newExcess > 0 && wait === 0) await this.store.kvPut(`earnwait:${uid}`, t); else if (wait > 0 && !defer) { await sus('gold_quarantine', 'Bakiye arttı ama 30 dakikadır finans kaydı gelmedi; artış karantinada (harcanamaz)', tr.quarantined); defer = true; } }
        if (tr.newExcess > 0 && !defer) await sus('gold_quarantine', `Altın ${tr.newExcess} kadar KARANTİNAYA alındı (doğrulanmamış artış; harcanamaz). Güvenilen: ${tr.trusted}, bildirilen: ${money}`, tr.newExcess); }
      { /* V4.3.35: meşru gelir kategorilerinden bağışlanabilir havuz (yönetici/test/belirsiz kaynak sayılmaz; tek eşitlemede üst sınırı aşan kaynak havuza girmez) */ let add = 0; for (const [src, amt] of Object.entries(cur.earn || {})) if (isLegitSrc(src) && amt > 0 && amt <= cfg.maxGainMoney) add += Math.round(amt); add = Math.min(add, gainOk); /* V4.3.125: uydurma/tekrar eden 'kazanç' bildirimi bağış havuzunu şişiremez */ if (add > 0) await this.store.kvUpdate<DonBank>(`donbank:${uid}`, (c) => ({ legit: (c?.legit || 0) + add, used: c?.used || 0 })); }
      const sk = Number(p.skewMs); if (Number.isFinite(sk) && Math.abs(sk) > cfg.maxClockSkewMs) await sus('clock_skew', `Telefon saati sunucudan ${Math.round(Math.abs(sk) / 60000)} dk ${sk > 0 ? 'İLERİ' : 'geri'} (sınır ${Math.round(cfg.maxClockSkewMs / 60000)} dk)`, sk);
      if (Number(p.clockJumps) > 0) await sus('clock_jump', `Oyun sırasında telefon saati ${Number(p.clockJumps)} kez ani değiştirildi (saat oynama şüphesi)`, Number(p.clockJumps));
      if (money !== undefined && money > cfg.maxMoneyAbs && money - (((await this.store.kvGet(`trust:${uid}`)) as any)?.money || 0) > 0) /* yönetici/sunucu kaynağı doğrulanmış yüksek bakiye şüpheli değildir */ await sus('money_abs', `Para ${money} mutlak üst sınırı (${cfg.maxMoneyAbs}) aşıyor`, money);
      if (diamonds !== undefined && diamonds > cfg.maxDiamondAbs && (!this.audit || held > 0)) await sus('diamond_abs', `Elmas ${diamonds} mutlak üst sınırı (${cfg.maxDiamondAbs}) aşıyor`, diamonds);
      for (const f of cur.flags || []) if (/^(root|hook|patcher|guardian|tamper|emulator|debug)/.test(f)) await sus('integrity', `İstemci bütünlük işareti: ${f}`);
      const sg = (cur.flags || []).find((f) => f.startsWith('sig:'))?.slice(4); if (sg) { await this.store.kvUpdate<string[]>('ops:sigsseen', (c) => (c?.includes(sg) ? undefined : [...(c || []), sg].slice(-20))); if (cfg.allowedSigs.length && !cfg.allowedSigs.includes(sg)) await sus('apk_signature', `APK imzası beklenenden farklı (${sg}); değiştirilmiş/yeniden imzalanmış uygulama olabilir`); }
      for (const [src, amt] of Object.entries(cur.earn || {})) { const lim = (await this.store.kvGet(`ops:srcmax:${src}`)) as number | undefined; if (lim && amt > lim) await sus('source_over', `Kaynak "${src}" bu aralıkta ${amt} kazandırdı (üst sınır ${lim})`, amt); }
      await this.store.kvPut(`prof:${uid}`, cur);
      const dk = `profh:${uid}:${day(t)}`; const h = ((await this.store.kvGet(dk)) as any) || { day: day(t), first: cur, min: {}, max: {} }; h.last = cur;
      for (const k of ['money', 'diamonds', 'gold', 'level'] as const) { const v = (cur as any)[k]; if (v === undefined) continue; h.min[k] = Math.min(h.min[k] ?? v, v); h.max[k] = Math.max(h.max[k] ?? v, v); }
      await this.store.kvPut(dk, h);
      if (dev) { const dl = ((await this.store.kvGet(`devh:${uid}`)) as { deviceId: string; first: number; last: number; ip?: string }[] | undefined) || []; const e = dl.find((x) => x.deviceId === dev); if (e) { e.last = t; e.ip = maskIp(ip) ?? e.ip; } else dl.push({ deviceId: dev, first: t, last: t, ip: maskIp(ip) }); await this.store.kvPut(`devh:${uid}`, dl.slice(-20));
        await this.store.kvUpdate<number[]>(`devidx:${dev}`, (c) => (c?.includes(uid) ? undefined : [...(c || []), uid])); }
      await this.names(uid, 'user', cur.username); await this.names(uid, 'club', cur.club);
      return { ok: true as const, flagged };
    });
  }
  /** Seviye atlaması yönetimin verdiği seviye ya da EXP ile açıklanıyor mu? */
  private async givenXp(uid: number, since: number, level: number) { const from = since - 600_000; const d = ((await this.store.kvGet(`dir:${uid}`)) as Directive[] | undefined) || []; if (d.some((x) => x.type === 'restore' ? (x.appliedAt || x.at) >= from : x.type === 'patch' && x.status !== 'failed' && (x.appliedAt || x.at) >= from && ((x.params?.set?.managerLevel || 0) >= level || x.params?.add?.xp > 0 || x.params?.set?.xp > 0))) return true; for (const g of ((await this.store.kvGet(`gift:u:${uid}`)) as any[]) || []) if (g.st === 'claimed' && g.claimedAt >= from) { const c = (await this.store.kvGet(`gift:c:${g.cid}`)) as any; if (c?.rewards?.some((r: any) => r.type === 'xp')) return true; } return (((await this.store.kvGet(`promo:ent:${uid}`)) as any[]) || []).some((e) => e.claimed && (e.claimedAt || 0) >= from && e.rewards?.some((r: any) => r.type === 'xp')); }
  private async names(uid: number, kind: 'user' | 'club', value?: string) { if (!value) return; const k = `nameh:${uid}`; const l = ((await this.store.kvGet(k)) as { kind: string; value: string; at: number }[] | undefined) || []; const last = [...l].reverse().find((x) => x.kind === kind); if (last?.value === value) return; l.push({ kind, value, at: this.now() }); await this.store.kvPut(k, l.slice(-40)); }
  async addSuspect(s: Omit<Suspect, 'id' | 'at' | 'status'>) { const same = (await this.store.kvList('susp:')).map((x) => x.value as Suspect).find((x) => x && x.uid === s.uid && x.kind === s.kind && x.detail === s.detail && x.status === 'open'); if (same) return same; /* aynı açık kayıt her eşitlemede tekrar yazılmaz (yönetici paneli şişmesin) */ const at = this.now(); const seq = (await this.store.kvUpdate<number>('susp:seq', (c) => (c ?? 0) + 1)) as number; const rec: Suspect = { ...s, id: `${pad(seq)}`, at, status: 'open' }; await this.store.kvPut(`susp:${rec.id}`, rec); return rec; }

  /** V4.3.248: gerçek bir uyuşmazlığı kaydeder. Aynı işlem tekrar denenirse yeni kayıt açılmaz, sayacı artar; yönetici kararı korunur. Otomatik ceza YOKTUR. */
  async sec(e: SecIn): Promise<Suspect> {
    const { uid, kind, dk, ...x } = e; const t = this.now(); const daily = dk !== undefined || !x.tx; const k = `seck:${uid}:${S.hashString([kind, x.op, x.product, dk ?? x.tx ?? '', daily ? day(t) : ''].join('|')).toString(36)}`; const ex = (await this.store.kvGet(k)) as string | undefined;
    if (ex) { const u = await this.store.kvUpdate<Suspect>(`susp:${ex}`, (c) => (!c?.sec || (daily && c.status !== 'open') ? undefined : { ...c, ...(daily && x.diff !== undefined ? { delta: Math.max(c.delta || 0, x.diff) } : {}), sec: { ...c.sec, n: c.sec.n + 1, last: t, ...(daily ? { client: typeof x.client === 'string' ? x.client.slice(0, 80) : x.client ?? c.sec.client, server: typeof x.server === 'string' ? x.server.slice(0, 80) : x.server ?? c.sec.server, tx: x.tx?.slice(0, 80) ?? c.sec.tx, ...(x.q ? { q: (c.sec.q || 0) + x.q, diff: (c.sec.q || 0) + x.q, result: 'blocked' as const } : {}) } : {}) } })); if (u && (!daily || u.status === 'open') && u.sec!.last === t) return u; }
    const p = (await this.store.kvGet(`prof:${uid}`)) as Profile | undefined; const a = (await this.store.kvGet(`tacc:${uid}`)) as any; const ig = (await this.store.kvGet(`integ:${uid}`)) as any; const u = await this.store.byId(uid); const club = await this.store.clubOf(uid).catch(() => undefined);
    const test = !!a?.enabled && (a.from == null || t >= a.from) && (a.to == null || t <= a.to); const flags = (p?.flags || []).filter((f) => !f.startsWith('sig:')); const cut = (v: unknown) => (typeof v === 'string' ? v.slice(0, 80) : typeof v === 'number' && Number.isFinite(v) ? v : v === undefined ? undefined : String(v).slice(0, 80));
    const sec: SecInfo = { ...x, server: cut(x.server) as any, client: cut(x.client) as any, tx: x.tx?.slice(0, 80), product: x.product?.slice(0, 60), user: u?.username, team: p?.club || (club as any)?.name, device: p?.model, app: p?.appVersion, platform: p?.platform, test, ...(flags.length ? { flags } : {}), ...(ig?.v ? { integ: ig.v } : {}), n: 1, last: t };
    const seq = (await this.store.kvUpdate<number>('susp:seq', (c) => (c ?? 0) + 1)) as number; const rec: Suspect = { id: `${pad(seq)}`, uid, kind, detail: x.reason, delta: x.diff, at: t, status: x.result === 'safe' ? 'clean' : 'open', ...(x.result === 'safe' ? { by: 'sistem', mark: 'safe' as const } : {}), sec }; await this.store.kvPut(`susp:${rec.id}`, rec); await this.store.kvPut(k, rec.id);
    if (x.result !== 'safe' && (x.risk === 'high' || x.risk === 'critical')) await this.alert?.(`Şüpheli işlem: ${sec.user || '#' + uid} · ${x.op}`, uid); return rec;
  }
  /** Yönetim bildirimi (app.ts bağlar). */
  alert?: (text: string, uid: number) => unknown;
  audit?: import('./saveAudit').SaveAudit;

  /** Yedek: JSON kayıt anlık görüntüsü. En fazla keepDaily gün + keepIntraday gün içi; yönetici yedekleri silinmez. */
  /** V4.3.257: yüklenen kayıttaki finans defterinin YENİ satırlarını neden özeti olarak biriktirir (kategori.not → net tutar). Yalnız günlük açıklaması; bakiyeye ve kazanç doğrulamasına etkisi yoktur. */
  private async noteWhy(uid: number, o: any): Promise<void> {
    const L = (Array.isArray(o?.eco?.ledger) ? o.eco.ledger : []).filter((r: any) => r && Number.isSafeInteger(r.id) && Number.isSafeInteger(r.amt) && r.amt !== 0); if (!Array.isArray(o?.eco?.ledger)) return; const max = L.reduce((a: number, r: any) => Math.max(a, r.id), 0); const career = Number(o.createdAt) || 0;
    await this.store.kvUpdate<LogWhy>(`logwhy:${uid}`, (c) => { if (!c || c.career !== career || max < c.last) return { career, last: max, m: {} }; const m = { ...c.m }; for (const r of L) if (r.id > c.last) { const tok = (v: unknown) => String(v || '').split(':')[0].toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24); const cat = tok(r.cat) || 'other'; const n = /^[a-z0-9_-]+(:|$)/i.test(String(r.note || '')) ? tok(r.note) : tok(r.key); const k = n ? `${cat}.${n}` : cat; m[k] = (m[k] || 0) + r.amt; } return { career, last: max, m: Object.fromEntries(Object.entries(m).slice(0, 60)) }; });
  }
  /** Bakiye değişimini biriken defter satırlarıyla açıklar ve özeti sıfırlar; tutmayan kısım "fark" olarak AÇIKÇA yazılır. */
  private async takeWhy(uid: number, d: number): Promise<string | undefined> {
    const c = (await this.store.kvGet(`logwhy:${uid}`)) as LogWhy | undefined; const all = Object.entries(c?.m || {}).filter(([, v]) => v !== 0); if (!c || !all.length) return undefined; await this.store.kvPut(`logwhy:${uid}`, { ...c, m: {} });
    const top = all.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4); const rest = d - top.reduce((a, [, v]) => a + v, 0); return [...top.map(([k, v]) => `${k}:${v}`), ...(rest ? [`${all.length > 4 ? 'other' : 'fark'}:${rest}`] : [])].join(', ');
  }
  async backup(uid: number, data: string, by: 'client' | 'admin' | 'pre-restore' = 'client'): Promise<{ ok: true; ts: number } | { error: string }> {
    if (typeof data !== 'string' || data.length < 2 || data.length > 20_000_000) return { error: 'bad_size' }; let obj: any; try { obj = JSON.parse(data); } catch { return { error: 'bad_json' }; }
    return this.lock(async () => {
      if (by === 'client') { await this.verifyEarn(uid, obj); try { await this.audit?.backup(uid, obj); } catch (e) { console.error('[kayıt denetimi]', uid, String((e as Error)?.message || e).slice(0, 200)); } } /* yedek aralığından bağımsız: yeni gelirler hemen doğrulanır */
      const t = this.now(); const cfg = await this.cfg(); const last = (await this.store.kvGet(`snaplast:${uid}`)) as number | undefined; if (by === 'client' && last && t - last < cfg.backupMinGapMs) return { error: 'too_soon' };
      const sum = S.checksum(data); const prevSum = (await this.store.kvGet(`snapsum:${uid}`)) as string | undefined; if (by === 'client' && prevSum === sum) return { ok: true as const, ts: last || t };
      await this.store.kvPut(`snap:${uid}:${pad(t, 15)}`, { ts: t, by, size: data.length, sum, summary: summarize(obj), data }); await this.store.kvPut(`snaplast:${uid}`, t); await this.store.kvPut(`snapsum:${uid}`, sum);
      await this.prune(uid, cfg); return { ok: true as const, ts: t };
    });
  }
  /** Yüklenen kayıttaki finans defterini doğrular; ilk seferde önceki yedeklerdeki kadrolar da kanıt olarak kullanılır. Hata yedeklemeyi bozmaz (para karantinada kalır). */
  private async verifyEarn(uid: number, obj: any) {
    try { await this.noteWhy(uid, obj); } catch { /* günlük açıklaması yedeği engellemez */ } if (!this.earn) return; try { let hist: any[] = []; if (!(await this.earn.hasEvidence(uid))) hist = (await this.store.kvList(`snap:${uid}:`)).sort((a, b) => (a.key < b.key ? 1 : -1)).slice(0, 8).map((x) => { try { const o = JSON.parse(x.value.data); return { createdAt: o.createdAt, players: o.players }; } catch { return null; } }).filter(Boolean); await this.earn.process(uid, obj, hist); await this.store.kvDel(`earnwait:${uid}`); } catch (e) { console.error('[kazanç doğrulama]', uid, String((e as Error)?.message || e).slice(0, 200)); }
  }
  /** Güncelleme öncesi karantinalar: oyuncu girmese de sunucudaki son yedeğiyle yeniden değerlendirilir. Her çağrıda en çok n hesap. */
  async reviewOld(n = 20): Promise<number> {
    if (!this.earn) return 0; let done = 0; for (const x of await this.store.kvList('trust:')) { if (done >= n) break; const uid = Number(x.key.split(':')[1]); if (!(Number(x.value?.quar) > 0) || !Number.isInteger(uid) || (await this.earn.hasEvidence(uid)) || (await this.store.kvGet(`earnold:${uid}`))) continue;
      done++; await this.store.kvPut(`earnold:${uid}`, this.now()); await this.lock(async () => { const sn = (await this.store.kvList(`snap:${uid}:`)).sort((a, b) => (a.key < b.key ? 1 : -1))[0]; if (!sn) return; let o: any; try { o = JSON.parse(sn.value.data); } catch { return; } await this.verifyEarn(uid, o); }); } return done;
  }
  /** Doğrulama tamamlanınca, para artışı yüzünden açılmış ESKİ otomatik uyarılar kapanır (yönetici kararı verilmiş kayıtlara dokunulmaz). */
  async settleSuspects(uid: number, clear: boolean) { for (const x of await this.store.kvList('susp:')) { const s = x.value as Suspect; if (s?.uid !== uid || s.status !== 'open' || !(s.kind === 'gold_quarantine' || (clear && ['money_jump', 'earn_review'].includes(s.kind)))) continue; await this.setSuspect(s.id, 'clean', clear ? 'Kazançlar sunucu kayıtlarıyla otomatik doğrulandı' : 'Kazançlar sekmesindeki kayda taşındı', 'sistem'); } }
  private async prune(uid: number, cfg: OpsCfg) {
    const all = (await this.store.kvList(`snap:${uid}:`)).map((x) => ({ key: x.key, ts: x.value.ts as number, by: x.value.by as string })).sort((a, b) => b.ts - a.ts); const keepDays = new Set<string>(); const keep = new Set<string>(); let intraday = 0;
    let other = 0; for (const s of all) { if (s.by !== 'client') { if (++other <= 20) keep.add(s.key); continue; } const d = day(s.ts); if (intraday < cfg.keepIntraday) { intraday++; keep.add(s.key); continue; } if (!keepDays.has(d) && keepDays.size < cfg.keepDaily) { keepDays.add(d); keep.add(s.key); } }
    for (const s of all) if (!keep.has(s.key)) await this.store.kvDel(s.key);
  }
  async snapshots(uid: number) { return (await this.store.kvList(`snap:${uid}:`)).map((x) => { const v = x.value; return { ts: v.ts, by: v.by, size: v.size, summary: v.summary }; }).sort((a, b) => b.ts - a.ts); }
  async snapshot(uid: number, ts: number) { return (await this.store.kvGet(`snap:${uid}:${pad(ts, 15)}`)) as { ts: number; by: string; data: string; summary: any } | undefined; }

  // ---------- Yönergeler ----------
  /** V4.3.51 güvenlik: veri hedefe taşınmadan kuyruğa girmiş "taşıma sonrası boşaltma" talimatı asla uygulanmaz (oyuncunun verisi kaybolmasın); seviye profildeki değere döner. */
  private async dropUnsafeWipes(uid: number) {
    const l = ((await this.store.kvGet(`dir:${uid}`)) as Directive[] | undefined) || []; const bad = l.filter((d) => d.status === 'pending' && d.type === 'patch' && String(d.reason).startsWith('Taşıma sonrası boşaltma')); if (!bad.length) return;
    const xs = (await this.store.kvList('xfer:')).map((x) => x.value).filter(Boolean); const unsafe = bad.filter((d) => { const m = /#(\d+)→#(\d+)/.exec(d.reason); const to = m ? Number(m[2]) : -1; return !xs.some((x: any) => x.from === uid && x.to === to && x.directive && x.at >= d.at - 5000); });
    if (!unsafe.length) return; await this.store.kvUpdate<Directive[]>(`dir:${uid}`, (c) => { const a = c || []; for (const d of a) if (unsafe.some((u) => u.id === d.id) && d.status === 'pending') { d.status = 'failed'; d.appliedAt = this.now(); d.result = 'İPTAL: veri hedefe taşınmadan boşaltma uygulanmaz'; } return a; });
    const prof = (await this.store.kvGet(`prof:${uid}`)) as any; const lv = Number(prof?.level ?? prof?.managerLevel); if (lv > 0) await this.setServerLevel(uid, lv);
  }
  async pending(uid: number): Promise<Omit<Directive, 'by'>[]> { await this.dropUnsafeWipes(uid); return (((await this.store.kvGet(`dir:${uid}`)) as Directive[] | undefined) || []).filter((d) => d.status === 'pending').map(({ by: _by, ...r }) => r); }
  /** V4.3.224: sistem iadesi (Otomatik Savaş): aynı işlem kimliği ikinci kez iade üretmez; cihaz çevrimiçi olunca bir kez uygulanır. */
  async refundDiamonds(uid: number, key: string, n: number, why: string): Promise<void> { const id = `D-aw-${key}`.slice(0, 80); await this.store.kvUpdate<Directive[]>(`dir:${uid}`, (c) => { const l = c || []; if (l.some((x) => x.id === id)) return undefined; return [...l, { id, type: 'patch', params: { add: { diamonds: n } }, by: 'sistem', reason: why, at: this.now(), status: 'pending' } as unknown as Directive].slice(-100); }); }
  async directives(uid: number) { return (((await this.store.kvGet(`dir:${uid}`)) as Directive[] | undefined) || []).slice().reverse(); }
  async ack(uid: number, id: string, ok: boolean, result?: string) { let hit = false; await this.store.kvUpdate<Directive[]>(`dir:${uid}`, (c) => { const l = c || []; const d = l.find((x) => x.id === id && x.status === 'pending'); if (!d) return undefined; hit = true; d.status = ok ? 'applied' : 'failed'; d.appliedAt = this.now(); d.result = String(result || '').slice(0, 300); return l; }); return hit; }
  /** Yönerge kuyruğa girer. Sunucu-otoriter etkileri (seviye kaydı, klan kilidi) hemen uygulanır. */
  async queue(uid: number, type: DirType, params: any, reason: string, by: string): Promise<{ ok: true; id: string } | { error: string }> {
    if (!(await this.store.byId(uid))) return { error: 'no_user' }; if (!String(reason || '').trim() || reason.length > 300) return { error: 'reason_required' };
    if (type === 'patch') { const p = cleanPatch(params); if (!p) return { error: 'bad_patch' }; params = p; await adminTrustPatch(this.store, uid, p); if (p.set?.managerLevel !== undefined) await this.setServerLevel(uid, p.set.managerLevel); if (p.clanUnlock !== undefined) await this.store.kvPut(`clanunlock:${uid}`, !!p.clanUnlock); }
    else if (type === 'restore') { const ts = Number(params?.ts); const src = Number.isInteger(params?.fromUid) ? Number(params.fromUid) : uid; const sn = await this.snapshot(src, ts); if (!sn) return { error: 'no_snapshot' }; params = { ts, fromUid: src, size: sn.data.length, summary: sn.summary }; const lv = Number(sn.summary?.level); if (lv > 0) await this.setServerLevel(uid, lv); }
    else if (type === 'backup') { params = {}; }
    else if (type === 'message') { const m = String(params?.text || '').slice(0, 300); if (!m) return { error: 'bad_message' }; params = { text: m }; } else return { error: 'bad_type' };
    const seq = (await this.store.kvUpdate<number>('dir:seq', (c) => (c ?? 0) + 1)) as number; const d: Directive = { id: `d${pad(seq)}`, type, params, reason: reason.trim(), by, at: this.now(), status: 'pending' };
    await this.store.kvUpdate<Directive[]>(`dir:${uid}`, (c) => [...(c || []), d].slice(-100)); return { ok: true as const, id: d.id };
  }
  async setServerLevel(uid: number, level: number) { const lv = Math.max(1, Math.min(200, Math.floor(level))); await this.store.kvPut(`level:${uid}`, lv); await this.store.kvPut(`mxp:${uid}`, { accepted: S.totalXpToReach(lv), day: S.istDay(this.now()), dayGain: 0 }); return lv; }
  async clanUnlocked(uid: number) { return !!(await this.store.kvGet(`clanunlock:${uid}`)); }
  /** Klan kurma kapısı: sunucu seviye kaydı varsa ve eşiğin altındaysa, yönetici kilidi açmadıkça reddedilir. */
  async clanGate(uid: number): Promise<'ok' | 'level'> { const c = await this.cfg(); if (!c.enforceClanLevel) return 'ok'; if (await this.clanUnlocked(uid)) return 'ok'; const lv = (await this.store.kvGet(`level:${uid}`)) as number | undefined; return lv !== undefined && lv < c.clanMinLevel ? 'level' : 'ok'; }

  // ---------- Şüpheliler ----------
  async suspects(f: { status?: string; uid?: number; limit?: number } = {}) { let l = (await this.store.kvList('susp:')).map((x) => x.value as Suspect).filter((x) => x && x.id); if (f.status) l = l.filter((x) => x.status === f.status); if (f.uid) l = l.filter((x) => x.uid === f.uid); return l.sort((a, b) => b.at - a.at).slice(0, Math.min(500, f.limit || 200)); }
  async setSuspect(id: string, status: Suspect['status'], note: string, by: string, mark?: 'safe' | 'false') { const before = (await this.store.kvGet(`susp:${id}`)) as Suspect | undefined; if (!['open', 'clean', 'confirmed'].includes(status)) return false; let hit = false, susUid: number | undefined, susKind = ''; await this.store.kvUpdate<Suspect>(`susp:${id}`, (c) => { if (!c) return undefined; hit = true; c.status = status; c.note = String(note || '').slice(0, 300); c.by = by; if (mark && status === 'clean') c.mark = mark; else delete c.mark; if (by !== 'sistem') c.log = [...(c.log || []), { at: this.now(), by, to: status === 'clean' ? mark || 'clean' : status, note: c.note }].slice(-20); susUid = c.uid; susKind = c.kind; return c; });
    if (hit && status === 'clean' && before?.status !== 'clean' && before?.sec) { const A = (await import('./saveAudit')).SaveAudit; if (before.sec.q && before.sec.cur === 'diamond') await A.release(this.store, before.uid, before.sec.q); if (before.sec.pid) await A.okPlayer(this.store, before.uid, before.sec.pid); } void susUid; void susKind; return hit; }
  async seenSigs() { return ((await this.store.kvGet('ops:sigsseen')) as string[] | undefined) || []; }
  async setSourceMax(src: string, max: number) { if (!/^[a-z0-9_.-]{1,30}$/i.test(src) || !Number.isFinite(max) || max < 0) return false; if (max === 0) await this.store.kvDel(`ops:srcmax:${src}`); else await this.store.kvPut(`ops:srcmax:${src}`, Math.floor(max)); return true; }
  async sourceMax() { return (await this.store.kvList('ops:srcmax:')).map((x) => ({ source: x.key.slice('ops:srcmax:'.length), max: x.value as number })); }

  // ---------- Oyuncu listesi / profil ----------
  /** Google/Facebook hesabı bağlanmış (kayıtlı sayılan) oyuncular. */
  async linkedSet(): Promise<Set<number>> { return new Set((await this.store.kvList('oidl:')).filter((x) => Array.isArray(x.value) && x.value.length).map((x) => Number(String(x.key).split(':')[1]))); }
  private seenAt = new Map<number, number>();
  /** Her kimliği doğrulanmış istekte çağrılır; 30 sn'de bir yazılır. */
  async seen(uid: number) { const t = this.now(); if (t - (this.seenAt.get(uid) || 0) < 30_000) return; this.seenAt.set(uid, t); await this.store.kvPut(`seen:${uid}`, t); await this.dauMark(uid, t); }
  /** V4.3.244 — Günlük aktif kullanıcı: kullanıcı × İstanbul günü bir kez sayılır; sayı kalıcıdır. */
  private dauDay = 0; private dauSet = new Set<number>(); private readonly dayOf = (t: number) => Math.floor((t + 3 * 3600_000) / 86_400_000);
  private async dauMark(uid: number, t: number) { const d = this.dayOf(t); if (d !== this.dauDay) { this.dauDay = d; this.dauSet.clear(); } if (this.dauSet.has(uid)) return; this.dauSet.add(uid); await this.store.kvUpdate<{ ids: number[] }>(`dau:${d}`, (c) => (c?.ids.includes(uid) ? undefined : { ids: [...(c?.ids || []), uid] })); }
  /** Ortalama yalnız TAMAMLANMIŞ günlerden hesaplanır (bugün hariç). Sayaçtan önceki günler, oyuncu işlem günlüklerinden bir kez geriye dönük çıkarılır (günlük sınırlı tutulduğundan "en az" değeridir, est:true). */
  async dau() {
    const td = this.dayOf(this.now()); let bf = (await this.store.kvGet('dau:past')) as { from: number; n: Record<string, number> } | undefined;
    if (!bf) { const m = new Map<number, Set<number>>(); for (const x of await this.store.kvList('ulog:')) { const u = Number(String(x.key).split(':')[1]); for (const e of (x.value as { at: number }[]) || []) { const d = this.dayOf(e.at); if (d < td && d >= td - 30) { const s = m.get(d) || new Set<number>(); s.add(u); m.set(d, s); } } } bf = { from: td, n: Object.fromEntries([...m].map(([d, s]) => [d, s.size])) }; await this.store.kvPut('dau:past', bf); }
    const days: { d: string; n: number; est?: boolean }[] = []; for (let d = td; d >= td - 30; d--) { const c = (await this.store.kvGet(`dau:${d}`)) as { ids: number[] } | undefined; const k = new Date(d * 86_400_000).toISOString().slice(0, 10); const old = bf.n[d] || 0; if (d < bf.from && old) days.push({ d: k, n: Math.max(old, c?.ids.length || 0), est: true }); else if (c || d >= bf.from) days.push({ d: k, n: c?.ids.length || 0 }); }
    const full = days.slice(1); const avg = (n: number) => { const l = full.slice(0, n); return l.length ? { v: Math.round((l.reduce((a, x) => a + x.n, 0) / l.length) * 10) / 10, days: l.length } : null; }; return { today: days[0]?.n || 0, yesterday: full[0]?.n ?? null, avg7: avg(7), avg30: avg(30), days };
  }
  /** Sayaçlar: aktif (son N dk), kayıtlı/misafir, yeni, yasaklı. */
  async stats() {
    const t = this.now(); const users = await this.store.listUsers(); const profs = new Map<number, Profile>((await this.store.kvList('prof:')).map((x) => [x.value.uid as number, x.value as Profile])); const sn = new Map<number, number>((await this.store.kvList('seen:')).map((x) => [Number(String(x.key).split(':')[1]), x.value as number]));
    const lk = await this.linkedSet(); const isGuest = (u: { id: number; guest: boolean }) => u.guest && !lk.has(u.id); const last = (id: number) => Math.max(profs.get(id)?.at ?? 0, sn.get(id) ?? 0); const within = (ms: number) => users.filter((u) => t - last(u.id) <= ms && last(u.id) > 0).length;
    return { total: users.length, registered: users.filter((u) => !isGuest(u)).length, guests: users.filter((u) => isGuest(u)).length, banned: users.filter((u) => u.banned).length, online5: within(5 * 60_000), active1h: within(3600_000), active24h: within(86400_000), active7d: within(7 * 86400_000), new24h: users.filter((u) => t - u.createdAt <= 86400_000).length, new7d: users.filter((u) => t - u.createdAt <= 7 * 86400_000).length, neverSynced: users.filter((u) => !profs.has(u.id)).length, at: t };
  }
  /** Birleşik olay günlüğü: giriş/API (ulog) + ekonomi değişimleri + şüpheler + yönerge/yönetici işlemleri. */
  async logs(q: { uid?: number; q?: string; cat?: string; dir?: string; from?: number; to?: number; limit?: number; source?: string; currency?: string; actor?: string; dateFrom?: string; dateTo?: string; raw?: boolean; bg?: boolean }, ulogs: (uid: number) => Promise<{ at: number; ev: string; path?: string; m?: string; status?: number; ip?: string }[]>, audit: () => Promise<{ at: number; admin: string; method: string; path: string; status: number; legacy?: boolean; reason?: string; before?: unknown; after?: unknown }[]>) {
    let hidden = 0; const users = await this.store.listUsers(); const nm = new Map(users.map((u) => [u.id, u.username])); const rows: LogRow[] = []; const uids = q.uid ? [q.uid] : users.map((u) => u.id);
    const catOf = (p = ''): string => /\/clan/.test(p) ? 'klan' : /(purchase|billing|iap|gold)/.test(p) ? 'satin_alma' : /(market|loan|transfer)/.test(p) ? 'pazar' : /(chat|social|friend|msg)/.test(p) ? 'sosyal' : 'islem';
    const TR: Record<string, string> = { register: 'Kayıt oldu', login: 'Giriş yaptı', login_failed: 'Hatalı giriş denemesi' };
    for (const uid of uids) {
      for (const e of await ulogs(uid)) if (e.ev === 'api' && !q.bg && isBackground(e.path) && (e.status || 0) < 400) hidden++; else rows.push(e.ev === 'api' ? { at: e.at, uid, cat: catOf(e.path), dir: '', title: `${e.m || ''} ${e.path || ''}`.trim(), detail: `durum ${e.status ?? ''}${e.ip ? ' · IP ' + e.ip : ''}`, username: nm.get(uid), ex: explainPlayerApi(e, uid) } : { at: e.at, uid, cat: e.ev === 'login_failed' ? 'guvenlik' : 'giris', dir: '', title: TR[e.ev] || e.ev, detail: e.ip ? 'IP ' + e.ip : undefined, username: nm.get(uid), ex: explainAuth(e.ev, e.at, uid, e.ip) });
      const curSince = this.curSince ? await this.curSince() : Number.MAX_SAFE_INTEGER; for (const e of ((await this.store.kvGet(`elog:${uid}`)) as EconEv[] | undefined) || []) { const L = { money: ['para', e.at >= curSince ? '$' : 'TL'], diamond: ['elmas', 'Elmas'], gold: ['altin', 'Altın'], level: ['seviye', 'Seviye'] }[e.k]; const x = explainEco(e, curSince); rows.push({ at: e.at, uid, username: nm.get(uid), cat: L[0], dir: e.d > 0 ? 'in' : 'out', title: `${L[1]} ${e.d > 0 ? 'eklendi' : 'çıktı'} ${e.d > 0 ? '+' : ''}${e.d}`, detail: `${e.from} → ${e.to}${e.src ? ' · kaynak: ' + e.src : ''}`, amount: e.d, ex: { eventId: `eco:${uid}:${e.at}:${e.k}:${e.d}`, type: x.type, actor: 'system', action: x.action, note: x.note, outcome: x.outcome, tech: {}, before: e.from, after: e.to, correlationId: null, searchText: `${x.action} ${x.note}`.toLowerCase() } }); }
    }
    for (const s of await this.suspects({ limit: 500 })) if (!q.uid || s.uid === q.uid) rows.push({ at: s.at, uid: s.uid, username: nm.get(s.uid), cat: 'guvenlik', dir: '', title: `Şüpheli: ${s.kind}`, detail: s.detail, ex: explainSuspect(s.kind, s.detail, s.at, s.uid) });
    for (const a of await audit()) { const m = /\/(?:ban|punish|directive|snapshot|backup|profile|earnings)\/(\d+)/.exec(a.path); const uid = m ? Number(m[1]) : 0; if (q.uid ? uid !== q.uid : false) continue; if (!q.uid && !uid && !/\/admin\//.test(a.path)) continue; if (a.method === 'GET') continue; rows.push({ at: a.at, uid, username: nm.get(uid), cat: 'yonetici', dir: '', title: `${a.admin}: ${a.method} ${a.path}`, detail: `durum ${a.status}`, ex: explainAdmin(a) }); }
    for (const r of rows) enrichRow(r);
    const term = String(q.q || '').toLowerCase().trim(); let out = rows.filter((r) => (!q.cat || r.cat === q.cat) && (!q.dir || r.dir === q.dir) && (!q.from || r.at >= q.from) && (!q.to || r.at <= q.to) && (!term || `${r.username || ''} #${r.uid} ${r.title} ${r.detail || ''} ${r.cat} ${r.ex?.action || ''} ${r.ex?.note || ''} ${r.ex?.eventId || ''} ${r.ex?.transactionId || ''} ${r.ex?.correlationId || ''} ${r.ex?.source || ''}`.toLowerCase().includes(term)) && (!(q as any).type || String(r.ex?.type || '').startsWith(String((q as any).type))) && (!(q as any).outcome || r.ex?.outcome.tone === (q as any).outcome));
    const ir = istRange(q.dateFrom, q.dateTo); const sx = (q.source || '').toLowerCase(), cx = (q.currency || '').toLowerCase(), ax = (q.actor || '').toLowerCase();
    out = out.filter((r) => (!sx || (r.ex?.source || '').toLowerCase() === sx) && (!cx || (r.ex?.currency || '').toLowerCase() === cx) && (!ax || (r.ex?.actorRole || '').toLowerCase() === ax) && (!ir.from || r.at >= ir.from) && (!ir.to || r.at <= ir.to));
    out.sort((a, b) => b.at - a.at); const sl = out.slice(0, Math.min(1000, q.limit || 300)); return { total: out.length, hidden, rows: q.raw ? sl : sl.map(stripRaw), rawHidden: !q.raw };
  }
  /** Süreli/kalıcı yasak: minutes yoksa kalıcı. Süre dolunca sweepBans() yasağı kaldırır. */
  async setBan(uid: number, on: boolean, o: { minutes?: number; reason?: string; by?: string; caseNo?: string; category?: string } = {}): Promise<BanInfo | null> {
    if (!on) { await this.store.ban(uid, false); await this.store.kvDel(`banx:${uid}`); return null; }
    const at = this.now(); const m = Number(o.minutes) > 0 ? Math.min(Number(o.minutes), 60 * 24 * 3650) : 0;
    const info: BanInfo = { until: m ? at + m * 60000 : null, reason: String(o.reason || '').slice(0, 300), by: String(o.by || ''), at, ...(o.caseNo ? { caseNo: o.caseNo, category: o.category } : {}) };
    await this.store.ban(uid, true); await this.store.kvPut(`banx:${uid}`, info); return info;
  }
  async sweepBans() { const t = this.now(); let n = 0; for (const x of await this.store.kvList('banx:')) { const b = x.value as BanInfo; const uid = Number(String(x.key).split(':')[1]); if (b && b.until && b.until <= t && uid) { await this.store.ban(uid, false); await this.store.kvDel(x.key); n++; } } return n; }
  async banInfo(uid: number) { return ((await this.store.kvGet(`banx:${uid}`)) as BanInfo | undefined) || null; }
  async players(q: { search?: string; sort?: string; flagged?: boolean; banned?: boolean; activeMin?: number; kind?: string; newDays?: number; clanOf?: (uid: number) => Promise<string | undefined> } = {}) {
    await this.sweepBans(); const bx = new Map<number, BanInfo>((await this.store.kvList('banx:')).map((x) => [Number(String(x.key).split(':')[1]), x.value as BanInfo]));
    const users = await this.store.listUsers(); const profs = new Map<number, Profile>((await this.store.kvList('prof:')).map((x) => [x.value.uid as number, x.value as Profile])); const open = new Map<number, number>(); for (const s of await this.suspects({ status: 'open' })) open.set(s.uid, (open.get(s.uid) || 0) + 1);
    const devIp = new Map<number, string | undefined>(); for (const x of await this.store.kvList('devh:')) { const uid = Number(String(x.key ?? '').split(':')[1]); const l = x.value as { ip?: string; last: number }[]; if (uid && Array.isArray(l) && l.length) devIp.set(uid, [...l].sort((a, b) => b.last - a.last)[0].ip); }
    const sn = new Map<number, number>((await this.store.kvList('seen:')).map((x) => [Number(String(x.key).split(':')[1]), x.value as number])); const nowT = this.now(); const lk = await this.linkedSet();
    const term = String(q.search || '').toLowerCase().trim(); let rows = users.map((u) => { const p = profs.get(u.id); return { id: u.id, username: u.username, guest: u.guest && !lk.has(u.id), banned: u.banned, createdAt: u.createdAt, lastSeen: p?.at, level: p?.level ?? u.managerLevel, money: p?.money, diamonds: p?.diamonds, gold: p?.gold, club: p?.club, deviceId: p?.deviceId, appVersion: p?.appVersion, platform: p?.platform, ip: devIp.get(u.id), ban: u.banned ? bx.get(u.id) || null : null, lastActive: Math.max(p?.at ?? 0, sn.get(u.id) ?? 0) || undefined, skewMs: p?.skewMs, clan: undefined as string | undefined, flags: p?.flags || [], suspects: open.get(u.id) || 0 }; });
    const pm = /^fi-?\d{8}$/i.test(term) ? await this.store.kvGet(`pidx:FI-${term.replace(/\D/g, '')}`) : undefined; const pidOf = new Map<number, string>((await this.store.kvList('pid:')).map((x) => [Number(String(x.key).split(':')[1]), String(x.value)])); for (const r of rows as any[]) r.playerId = pidOf.get(r.id);
    if (term) rows = rows.filter((r) => r.id === pm || String(r.id) === term || r.username.toLowerCase().includes(term) || (r.club || '').toLowerCase().includes(term) || (r.deviceId || '').toLowerCase().includes(term));
    if (q.banned) rows = rows.filter((r) => r.banned);
    if (q.activeMin) rows = rows.filter((r) => r.lastActive && nowT - r.lastActive <= q.activeMin! * 60000);
    if (q.kind === 'guest') rows = rows.filter((r) => r.guest); if (q.kind === 'registered') rows = rows.filter((r) => !r.guest); if (q.newDays) rows = rows.filter((r) => nowT - r.createdAt <= q.newDays! * 86400000);
    if (q.flagged) rows = rows.filter((r) => r.suspects > 0 || r.flags.length > 0);
    const key = q.sort || 'lastSeen'; rows.sort((a, b) => key === 'active' ? (b.lastActive ?? 0) - (a.lastActive ?? 0) : key === 'money' ? (b.money ?? -1) - (a.money ?? -1) : key === 'level' ? (b.level ?? -1) - (a.level ?? -1) : key === 'created' ? b.createdAt - a.createdAt : (b.lastSeen ?? 0) - (a.lastSeen ?? 0)); rows = rows.slice(0, 500); if (q.clanOf) for (const r of rows) r.clan = await q.clanOf(r.id).catch(() => undefined); return rows;
  }
  async history(uid: number, days = 30) { const l = (await this.store.kvList(`profh:${uid}:`)).map((x) => x.value).sort((a, b) => (a.day < b.day ? 1 : -1)); return l.slice(0, days).map((h) => ({ day: h.day, first: pick(h.first), last: pick(h.last), min: h.min, max: h.max })); }
  async profile(uid: number) {
    const u = await this.store.byId(uid); if (!u) return null; const { passHash, ...user } = u as any;
    await this.sweepBans(); return { playerId: (await this.store.kvGet(`pid:${uid}`)) || null, ban: await this.banInfo(uid), user, club: (await this.store.clubOf(uid)) || null, profile: (await this.store.kvGet(`prof:${uid}`)) || null, devices: (await this.store.kvGet(`devh:${uid}`)) || [], names: (await this.store.kvGet(`nameh:${uid}`)) || [], history: await this.history(uid), snapshots: await this.snapshots(uid), directives: await this.directives(uid), suspects: await this.suspects({ uid, limit: 50 }), clanUnlock: await this.clanUnlocked(uid), serverLevel: (await this.store.kvGet(`level:${uid}`)) ?? null, goldBal: (await this.store.kvGet(`gold:${uid}`)) || null, trust: (await this.store.kvGet(`trust:${uid}`)) || null, identities: (((await this.store.kvGet(`oidl:${uid}`)) as any[] | undefined) || []).map((i) => ({ provider: i.provider, email: i.emailFull || i.email || null, masked: !i.emailFull, name: i.name || null, at: i.at })), oauthOnly: !!(await this.store.kvGet(`oauthonly:${uid}`)), linkedAccounts: await this.sameDevice(uid) };
  }
  async sameDevice(uid: number) { const devs = ((await this.store.kvGet(`devh:${uid}`)) as { deviceId: string }[] | undefined) || []; const out = new Set<number>(); for (const d of devs) for (const o of ((await this.store.kvGet(`devidx:${d.deviceId}`)) as number[] | undefined) || []) if (o !== uid) out.add(o); return [...out]; }

  // ---------- Cihaz / profil taşıma ----------
  /** Eski hesabın profilini yeni hesaba taşır: son yedek "restore" yönergesi olarak hedefe gider; satın alımlar, altın bakiyesi, seviye ve klan kilidi taşınır; kaynak hesap boşaltılır (yasaklanmaz). */
  async transfer(fromUid: number, toUid: number, reason: string, by: string, partial = false): Promise<{ ok: true; moved: string[]; directive?: string } | { error: string }> {
    if (fromUid === toUid) return { error: 'same_user' }; const a = await this.store.byId(fromUid), b = await this.store.byId(toUid); if (!a || !b) return { error: 'no_user' }; if (!String(reason || '').trim()) return { error: 'reason_required' };
    const moved: string[] = []; let snaps = await this.snapshots(fromUid); let directive: string | undefined;
    /* V4.3.50: düzenli yedek yoksa ya da bulut kaydı daha yeniyse, kaynağın bulut kaydı yedek olarak alınır (aksi halde oyun verisi taşınmaz) */
    try { const cv = (await this.store.kvGet(`cloud:${fromUid}:main`)) as { meta?: { savedAt?: number }; env?: { data?: string } } | undefined; const cd = cv?.env?.data; if (cd && (!snaps[0] || (cv?.meta?.savedAt ?? 0) > snaps[0].ts)) { const bk = await this.backup(fromUid, cd, 'admin'); if ('ok' in bk) { snaps = await this.snapshots(fromUid); moved.push('bulut kaydı yedeğe alındı'); } } } catch { /* yedek yoksa aşağıda uyarılır */ }
    if (!snaps[0] && !partial) { /* oyun verisi sunucuda yok: HİÇBİR şey değiştirmeden dur; kaynak cihazdan yedek iste (hesap oyunu açınca yüklenir), sonra taşıma yeniden denenir */ const pend = (await this.directives(fromUid)).some((d) => d.type === 'backup' && d.status === 'pending'); if (!pend) await this.queue(fromUid, 'backup', {}, `Taşıma için yedek isteği (#${fromUid}→#${toUid})`, by); return { error: 'no_save' }; }
    if (snaps[0]) { const r = await this.queue(toUid, 'restore', { ts: snaps[0].ts, fromUid }, `Taşıma (#${fromUid}→#${toUid}): ${reason}`, by); if ('ok' in r) { directive = r.id; moved.push('kayıt (yedek)'); } }
    const gb = (await this.store.kvGet(`gold:${fromUid}`)) as { real: number; test: number } | undefined; if (gb) { const cur = ((await this.store.kvGet(`gold:${toUid}`)) as { real: number; test: number } | undefined) || { real: 0, test: 0 }; await this.store.kvPut(`gold:${toUid}`, { real: cur.real + gb.real, test: cur.test + gb.test }); await this.store.kvPut(`gold:${fromUid}`, { real: 0, test: 0 }); moved.push('altın bakiyesi'); }
    let n = 0; for (const p of await this.store.kvList('pur:')) { if (String(p.value?.userId) === String(fromUid)) { await this.store.kvPut(p.key, { ...p.value, userId: String(toUid), movedFrom: fromUid }); n++; } } if (n) moved.push(`${n} satın alma kaydı`);
    const lv = (await this.store.kvGet(`level:${fromUid}`)) as number | undefined; if (lv) { await this.setServerLevel(toUid, lv); moved.push('sunucu seviyesi'); }
    if (await this.clanUnlocked(fromUid)) await this.store.kvPut(`clanunlock:${toUid}`, true);
    const nm = ((await this.store.kvGet(`nameh:${fromUid}`)) as any[] | undefined) || []; if (nm.length) { const tn = ((await this.store.kvGet(`nameh:${toUid}`)) as any[] | undefined) || []; await this.store.kvPut(`nameh:${toUid}`, [...tn, ...nm.map((x) => ({ ...x, from: fromUid }))].slice(-60)); moved.push('isim geçmişi'); }
    /* V4.3.56: kaynağın klan üyeliği/başkanlığı hedefe aktarılır; önceki klan bilgisi kayıtta tutulur */
    let clan: any; if (this.clanHook) { try { clan = await this.clanHook(fromUid, toUid, by, reason.trim(), String((b as any).username || (b as any).name || `#${toUid}`)); } catch { clan = undefined; } if (clan?.note) moved.push(clan.note); }
    const recKey = `xfer:${pad(this.now(), 15)}`; const rec: any = { at: this.now(), from: fromUid, to: toUid, fromName: (a as any).username || (a as any).name, toName: (b as any).username || (b as any).name, reason: reason.trim(), by, moved, directive, clan: clan?.info }; await this.store.kvPut(recKey, rec);
    if (!snaps[0]) { moved.push('KISMİ taşıma: oyun kaydı (kadro/kartlar) yok; kaynak hesap boşaltılmadı');
      /* sunucudaki son eşitleme özeti (para, Elmas, seviye, XP) hedefin oyununa yazılır; üst sınır 1 trilyon (yönerge güvenlik sınırı) */
      const pf = (await this.store.kvGet(`prof:${fromUid}`)) as Profile | undefined; const cap = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(Math.trunc(v), 1e12) : undefined);
      const set: Record<string, number> = {}; for (const [k, v] of [['money', cap(pf?.money)], ['diamonds', cap(pf?.diamonds)], ['managerLevel', cap(pf?.level)], ['xp', cap(pf?.xp)]] as [string, number | undefined][]) if (v !== undefined && !(k === 'managerLevel' && v < 1)) set[k] = v;
      if (Object.keys(set).length) { const q = await this.queue(toUid, 'patch', { set }, `Profil taşıma özeti (#${fromUid}→#${toUid}): ${reason}`, by); if ('ok' in q) moved.push(`özet değerler hedefe yazılacak (${Object.entries(set).map(([k, v]) => `${k}=${v}`).join(', ')}) — hedef hesap oyunu açınca uygulanır`); } }
    else { /* V4.3.49: kaynak hesap yasaklanmaz; veri hedefe TAŞINDIĞI için kaynak boşaltılır (çift kullanım olmaz), hesap açık kalır */ const sq = await this.queue(fromUid, 'patch', { set: { money: 0, diamonds: 0, gold: 0, managerLevel: 1, xp: 0 }, clear: ['cards', 'packs', 'goldItems', 'inventory'] }, `Taşıma sonrası boşaltma (#${fromUid}→#${toUid}): ${reason}`, by); if ('ok' in sq) moved.push('kaynak hesap boşaltıldı (yasaklanmadı)'); await this.store.kvPut(`level:${fromUid}`, 1); } await this.store.kvPut(recKey, { ...rec, moved }); return { ok: true as const, moved, directive };
  }
  async transfers() { return (await this.store.kvList('xfer:')).map((x) => x.value).sort((a, b) => b.at - a.at).slice(0, 200); }
  /** Cihaz kimliği taşıma: kimlik başka hesaba bağlanır (kayıt/ban denetiminde "aynı cihaz" ilişkisi için). */
  async moveDevice(deviceId: string, toUid: number, reason: string, by: string) {
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(deviceId)) return { error: 'bad_device' } as const; if (!(await this.store.byId(toUid))) return { error: 'no_user' } as const; if (!String(reason || '').trim()) return { error: 'reason_required' } as const;
    const owners = ((await this.store.kvGet(`devidx:${deviceId}`)) as number[] | undefined) || []; for (const o of owners) { const l = ((await this.store.kvGet(`devh:${o}`)) as any[] | undefined) || []; await this.store.kvPut(`devh:${o}`, l.filter((x) => x.deviceId !== deviceId)); }
    const t = this.now(); const l = ((await this.store.kvGet(`devh:${toUid}`)) as any[] | undefined) || []; l.push({ deviceId, first: t, last: t, movedBy: by }); await this.store.kvPut(`devh:${toUid}`, l.slice(-20)); await this.store.kvPut(`devidx:${deviceId}`, [toUid]);
    await this.store.kvPut(`xfer:${pad(t, 15)}`, { at: t, from: owners[0], to: toUid, reason: reason.trim(), by, moved: ['cihaz kimliği ' + deviceId.slice(0, 6) + '…'] }); return { ok: true as const, from: owners };
  }

  // ---------- Satın alımlar ----------
  async purchases(f: { uid?: number; limit?: number } = {}) {
    const rows = (await this.store.kvList('pur:')).map((x) => x.value).filter(Boolean).map((p: any) => ({ token: String(p.token || '').slice(0, 10) + '…', userId: p.userId, sku: p.sku, gold: p.gold, state: p.state, at: p.at, test: !!p.test, playVerified: !p.test && p.state !== 'cancelled', refunded: p.state === 'refunded', movedFrom: p.movedFrom }));
    const o = f.uid ? rows.filter((r) => String(r.userId) === String(f.uid)) : rows; return o.sort((a, b) => b.at - a.at).slice(0, Math.min(500, f.limit || 200));
  }

  // ---------- Yasaklı kelime ----------
  async words() { return ((await this.store.kvGet('chat:banned')) as string[] | undefined) || DEFAULT_WORDS; }
  async setWords(list: string[]) { const w = [...new Set(list.map((x) => String(x).toLowerCase().trim()).filter((x) => x.length >= 2 && x.length <= 30))].slice(0, 500); await this.store.kvPut('chat:banned', w); setBannedWords(w); return w; }
  async loadWords() { setBannedWords(await this.words()); }
  async chatMessages(limit = 100) { return (await this.store.kvList('gchat:m:')).map((x) => x.value).sort((a, b) => b.id - a.id).slice(0, limit); }
  async delChat(id: number) { const l = await this.store.kvList('gchat:m:'); const hit = l.find((x) => x.value?.id === id); if (hit) await this.store.kvDel(hit.key); return true; }
}
const maskIp = (ip?: string) => (ip ? String(ip).replace(/(\d+\.\d+)\.\d+\.\d+/, '$1.x.x').slice(0, 40) : undefined);
const pick = (p: any) => (p ? { money: p.money, diamonds: p.diamonds, gold: p.gold, level: p.level, at: p.at } : undefined);
const spentSrc = (v: unknown): string | undefined => { const o = Object.entries(sanitizeEarn(v) || {}).filter(([k, n]) => /^[a-z0-9_-]{1,24}$/i.test(k) && n > 0).sort((a, b) => b[1] - a[1]).slice(0, 4); return o.length ? o.map(([k, n]) => `${k}:-${n}`).join(', ') : undefined; };
function sanitizeEarn(e: unknown): Record<string, number> | undefined { if (!e || typeof e !== 'object') return undefined; const o: Record<string, number> = {}; for (const [k, v] of Object.entries(e as any).slice(0, 30)) if (/^[a-z0-9_.-]{1,30}$/i.test(k)) { const n = num(v); if (n !== undefined) o[k] = n; } return o; }
/** Özet: yedekten okunabilen alanlar (şema değişse de hata vermez). */
export function summarize(o: any) { const g = (...ks: string[]) => { for (const k of ks) { const v = o?.[k]; if (typeof v === 'number') return v; } return undefined; }; return { money: g('money'), diamonds: g('diamonds'), gold: g('gold'), level: g('managerLevel', 'level'), xp: g('xp'), players: Array.isArray(o?.players) ? o.players.length : undefined, club: o?.club?.name, season: o?.season ?? o?.seasonNo }; }
const ALLOWED_SET = ['money', 'diamonds', 'gold', 'managerLevel', 'xp'] as const; const ALLOWED_CLEAR = ['cards', 'packs', 'goldItems', 'inventory', 'progressSince'] as const;
/** Yama: yalnız beyaz listedeki alanlar; sayılar sınırlı. */
export function cleanPatch(p: any): { set?: Record<string, number>; add?: Record<string, number>; clear?: string[]; clanUnlock?: boolean; capMoney?: number } | null {
  if (!p || typeof p !== 'object') return null; const o: any = {}; let any = false;
  for (const grp of ['set', 'add'] as const) { const g = p[grp]; if (!g || typeof g !== 'object') continue; const r: Record<string, number> = {}; for (const k of ALLOWED_SET) { const v = g[k]; if (v === undefined) continue; if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1e12) return null; if (grp === 'set' && v < 0) return null; if (k === 'managerLevel' && (grp === 'add' || !Number.isInteger(v) || v < 1 || v > 200)) return null; r[k] = Math.trunc(v); } if (Object.keys(r).length) { o[grp] = r; any = true; } }
  if (Array.isArray(p.clear)) { const c = p.clear.filter((x: unknown) => (ALLOWED_CLEAR as readonly string[]).includes(String(x))); if (c.length) { o.clear = c; any = true; } }
  if (typeof p.clanUnlock === 'boolean') { o.clanUnlock = p.clanUnlock; any = true; } if (typeof p.capMoney === 'number' && p.capMoney >= 0 && p.capMoney <= 1e12) { o.capMoney = Math.trunc(p.capMoney); any = true; }
  return any ? o : null;
}
