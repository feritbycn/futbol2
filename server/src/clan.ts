import { screen as screenMsg } from './chatSafety';
import { levelOf } from './levelSource';
import { spendableGold, adjustTrust, debitTrust } from './trust';
import { createHash, randomBytes } from 'node:crypto';
import * as S from '@fi/shared';
import { Store } from './store';
import type { DonBank } from './donSrc';
import { ClanApply, cleanNote, CHIPS, type AppSource, type AppRec } from './clanApply';

/** war: klan savaşından doğan etkinlik (üst sınırlar uygulanır); 'ai' = ev sahibi kadroda yapay zekâ çoğunlukta. */
export interface StadEvCtx { importance: number; neutral?: boolean; war?: 'real' | 'ai' }
export type LedgerSource = 'ad' | 'donation' | 'task' | 'ticket' | 'sponsor' | 'tournament' | 'expense' | 'prize' | 'refund' | 'reversal' | 'admin';
const LEDGER_TR: Record<string, string> = { ad: 'Reklam desteği', donation: 'Bağış', task: 'Görev ödülü', ticket: 'Bilet', sponsor: 'Sponsor', tournament: 'Turnuva', prize: 'Turnuva ödülü', expense: 'Gider', refund: 'İade', reversal: 'Düzeltme', admin: 'Yönetici işlemi', war: 'Savaş galibiyet ödülü', weekly: 'Haftalık sıralama ödülü', ai: 'Yapay zekâ maaşı', facility: 'Tesis gideri', maint: 'Bakım gideri', staff: 'Personel gideri', transfer: 'Transfer bütçesi' };
/** V4.3.237: finans kategorisi. Kayıtların kendisi (ve hash zinciri) değişmez; kategori kaynak + referanstan türetilir, böylece eski kayıtlar da doğru ayrışır. */
/** Yapay zekâ takım ödemeleri, yetkisiz üyeye genel "Kadro gideri" olarak görünür (tutar, tarih ve bakiye aynı; kayıt değişmez). */
const maskAi = (d: { entries: LedgerEntry[] }): { entries: LedgerEntry[] } => ({ ...d, entries: d.entries.map((e) => (e.ref.startsWith('aihire:') ? { ...e, ref: '', note: e.dir === 'in' ? 'Kadro gideri iadesi' : 'Kadro gideri' } : e)) });
export type LedgerCat = LedgerSource | 'war' | 'weekly' | 'ai' | 'facility' | 'maint' | 'staff' | 'transfer';
export function ledgerCat(e: { source: string; ref: string; dir: string }): LedgerCat {
  const r = String(e.ref || '');
  if (e.source === 'task') return r.startsWith('war:') ? 'war' : r.startsWith('wkrew:') ? 'weekly' : r === 'transfer_budget' ? 'transfer' : 'task';
  if (e.source === 'expense') return r.startsWith('aihire:') ? 'ai' : r === 'facility:upkeep' || r === 'stadium:repair' ? 'maint' : /^(facility|stadium|center):/.test(r) ? 'facility' : r.startsWith('staff:') ? 'staff' : r === 'transfer_budget' ? 'transfer' : 'expense';
  return e.source as LedgerCat;
}
export interface LedgerEntry { id: string; seq: number; ts: number; dir: 'in' | 'out'; source: LedgerSource; amount: number; actor: number | null; anon: boolean; ref: string; prev: number; next: number; note: string; reverses?: string; verified: boolean; hash: string }
interface LedgerDoc { entries: LedgerEntry[]; keys: Record<string, string> }
export interface Member { userId: number; name: string; role: S.Role; joinedAt: number; lastActive: number }
interface DayState { key: number; eligible: number[]; login: number[]; loginPaid: boolean; wins: number; winsPaid: boolean; practice: number[]; practicePaid: boolean; donation: number; donationPaid: boolean; winIds: string[]; taskPaid: number }
interface WeekState { key: number; wins: number; winsPaid: boolean; taskPaid: number }
export interface Proposal { id: string; kind: string; amount: number; note: string; by: number; ends: number; yes: number[]; no: number[]; status: 'open' | 'passed' | 'rejected' | 'executed' | 'expired'; eligible: number[]; payload?: any }
export interface Clan {
  id: number; name: string; tag: string; desc: string; crest: string; leaderId: number; createdAt: number; centerLevel: number; xp: number; prestige: number; motivation: number; seen: string[]; fans: number; fanSeen: string[];
  balance: number; members: Record<number, Member>; joinMode: 'open' | 'approval' | 'invite'; minLevel: number; applications: number[]; invites: number[];
  ad: { month: string; committed: number; reserved: Record<string, { amount: number; uid: number; exp: number; day: number }>; views: Record<string, number>; lifetimeViews: number; lifetimeAmount: number; byDay: Record<string, number>; byWeek: Record<string, number>; byMonth?: Record<string, number>; contributors?: number[] };
  day: DayState; week: WeekState; proposals: Proposal[]; effects: S.Effect[]; stats: { wins: number; draws: number; losses: number; streak: number };
}
export interface Wallet { balance: number; earned: number; diamonds: number; cosmetic: number }
type Err = { error: string };
const ok = <T>(v: T): T => v;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export interface ClanHooks { win?(uid: number, matchId: string): Promise<unknown>; donate?(uid: number, amount: number, key: string): Promise<unknown>; checkin?(uid: number, day: string): Promise<unknown>; practice?(uid: number, day: string): Promise<unknown>; ad?(uid: number, key: string): Promise<unknown>; tour?(uid: number, matchId: string): Promise<unknown> }
/** 43: klan kısaltması 2–5 büyük harf/rakam; normalize + benzer-görünüm iskeleti (0→O, 1→I, 5→S, 8→B) ile global benzersiz; uygunsuz/taklit kısaltmalar reddedilir. */
const TAG_BLOCK = ['SEX', 'PORN', 'FUCK', 'FCK', 'SHIT', 'AMK', 'AQ', 'SIK', 'SIKTIR', 'OROS', 'PIC', 'NAZI', 'KKK', 'ISIS', 'PKK'];
const TAG_RESERVED = ['ADMIN', 'MOD', 'STAFF', 'DEV', 'GM', 'SYS', 'FIFA', 'UEFA', 'TFF', 'NIKE', 'ADIDAS', 'CLAUDE', 'ANTHR'];
export const normTag = (t: string) => String(t || '').normalize('NFKC').toUpperCase().replace(/[\s\[\]]/g, '');
export const tagSkeleton = (t: string) => normTag(t).replace(/0/g, 'O').replace(/1/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B').replace(/Z/g, '2').replace(/2/g, 'Z');
export function tagCheck(raw: string): 'ok' | 'invalid' | 'blocked' | 'reserved' { const t = normTag(raw); if (!/^[A-Z0-9]{2,5}$/.test(t)) return 'invalid'; const sk = tagSkeleton(t); if (TAG_BLOCK.some((b) => sk.includes(tagSkeleton(b)))) return 'blocked'; if (TAG_RESERVED.some((r) => sk === tagSkeleton(r))) return 'reserved'; return 'ok'; }
export class ClanService {
  hooks: ClanHooks = {};
  /** V4.3.15: klan kapasitesinden sayılan ek (yapay zekâ) oyuncu sayısı. */
  seats?: (clanId: number) => Promise<number>;
  /** 63/64: kalıcı olay defteri (isteğe bağlı bağlanır); ödül/sonuç olayları buradan tüketicilere dağıtılır. */
  events?: import('./events').EventLedger;
  private chain: Promise<unknown> = Promise.resolve();
  readonly ap: ClanApply;
  /** Başvuru/karar/davet olayları (bildirim outbox'ı buraya bağlanır; hata üyelik işlemini bozmaz). */
  onEvent?: (e: { type: 'apply' | 'decision' | 'inviteJoin'; clanId: number; uid: number; actor?: number; accepted?: boolean; inviterId?: number; key: string }) => void | Promise<void>;
  private emit(e: Parameters<NonNullable<ClanService['onEvent']>>[0]) { try { void Promise.resolve(this.onEvent?.(e)).catch(() => undefined); } catch { /* sessiz */ } }
  names?: { name(uid: number, fallback?: string): Promise<string> }; // görünen ad = takım adı (app.ts bağlar)
  constructor(private store: Store, private now: () => number = Date.now) { this.ap = new ClanApply(store, () => this.now()); }
  /** Başvuru süresi dolanları kapatır ve klan listesinden çıkarır. Kilit içinden çağrılır. */
  private async expireClan(c: Clan) { const ex = await this.ap.expire(c.id); if (ex.length) { c.applications = c.applications.filter((x) => !ex.includes(x)); await this.putClan(c); } }
  /** Davet kodu/bağlantı → doğrulanmış kaynak. Sunucu clanId + davetçi eşleşmesini ve davetçinin güncel yetkisini kontrol eder. */
  private async sourceOf(c: Clan, uid: number, ctx?: { code?: string; token?: string }): Promise<AppSource | { error: string }> {
    if (!ctx || (!ctx.code && !ctx.token)) return { type: 'search' };
    const inv = await this.ap.lookup(ctx); if (!inv || inv.clanId !== c.id) return { error: 'invite_invalid' };
    if (inv.kind === 'general') return { type: 'general', invId: inv.id };
    const m = c.members[inv.issuer]; if (!m || !this.can(c, inv.issuer, 'invite')) { await this.ap.revoke(inv.id, inv.issuer); return { error: 'invite_invalid' }; }
    if (inv.issuer === uid) return { type: 'search' }; // kendini davet etme: kaynak sayılmaz
    return { type: 'personal', inviterId: inv.issuer, inviterName: m.name, invId: inv.id };
  }
  /** Tüm değiştiren işlemler tek kuyrukta (atomik, çakışma yok). */
  private lock<T>(fn: () => Promise<T>): Promise<T> { if (this.store.withLock) return this.store.withLock('clan', fn); const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; } /* V4.3.125: süreçler arası kilit */
  run<T>(fn: () => Promise<T>) { return this.lock(fn); }

  async cfg(): Promise<S.ClanCfg> { return S.mergeClanCfg(await this.store.kvGet('cfg:clan')); }
  /** Üyenin etkin klan yetkileri: rol varsayılanı + liderin üyeye özel verdiği/aldığı yetkiler. */
  permsOf(c: Clan, uid: number): S.Perm[] { const m = c.members[uid]; return m ? S.effPerms(m.role, (c as any).perms?.[uid], (c as any).rolePerms?.[S.normRole(m.role)]) : []; }
  /** V4.3.253: hangi üyelerin yapay zekâ takımı olduğunu yalnız başkan ve takım alma/maaş yetkisi (Finans) verilen üye görür; diğerlerine sunucu bu bilgiyi göndermez. */
  seesAi(c: Clan, uid: number): boolean { return c.leaderId === uid || this.can(c, uid, 'finance'); }
  /** Yetkisiz görünüm: kiralık takımlar normal üye satırı biçiminde. */
  aiRows?: (clanId: number) => Promise<{ userId: number; name: string; role: 'member'; perms: Record<string, never>; lastActive: number; joinedAt: number; level: number; online: boolean; stat: { pts: number; win: number } }[]>;
  can(c: Clan, uid: number, p: S.Perm): boolean { return this.permsOf(c, uid).includes(p); }
  /** Lider: bir üyenin yetkisini aç/kapat (rol değişmez). Yetkiler sunucuda denetlenir. */
  async setPerm(actor: number, target: number, perm: S.Perm, on: boolean): Promise<{ ok: true; perms: S.Perm[] } | Err> {
    return this.lock(async () => {
      const c = await this.clanOf(actor); if (!c || !c.members[target]) return { error: 'not_found' }; if (c.members[actor].role !== 'leader') return { error: 'forbidden' };
      if (!S.GRANTABLE.includes(perm)) return { error: 'bad_perm' }; if (c.members[target].role === 'leader') return { error: 'bad_target' };
      const ov = ((c as any).perms ||= {}); const cur = ((ov[target] ||= {})); if (S.ROLE_PERMS[c.members[target].role].includes(perm) === on) delete cur[perm]; else cur[perm] = on; if (!Object.keys(cur).length) delete ov[target];
      await this.putClan(c); await this.audit(String(actor), 'perm', { target, perm, on }); return { ok: true as const, perms: this.permsOf(c, target) };
    });
  }
  async setCfg(over: any, actor: string) { const cur = (await this.store.kvGet('cfg:clan')) || {}; const merged = deepMerge(cur, over); await this.store.kvPut('cfg:clan', merged); await this.audit(actor, 'cfg', over); return S.mergeClanCfg(merged); }
  async audit(actor: string, action: string, detail: any) {
    const log: any[] = (await this.store.kvGet('audit:log')) || []; const prev = log.length ? log[log.length - 1].hash : ''; const e = { seq: log.length + 1, ts: this.now(), actor, action, detail, prev, hash: '' }; e.hash = sha(prev + JSON.stringify([e.seq, e.ts, actor, action, detail])); log.push(e); await this.store.kvPut('audit:log', log);
  }
  async auditLog(): Promise<any[]> { return (await this.store.kvGet('audit:log')) || []; }

  // ---------------------------------------------------------------- cüzdan (kişisel ONLINE hesap; reklam/satın alma kaynaklarından AYRI)
  async wallet(uid: number): Promise<Wallet> { return (await this.store.kvGet(`wallet:${uid}`)) || { balance: 0, earned: 0, diamonds: 0, cosmetic: 0 }; }
  private async putWallet(uid: number, w: Wallet) { await this.store.kvPut(`wallet:${uid}`, w); }
  /** Kilit İÇİNDE (run) çağrılır: tekil anahtarla cüzdandan düşer (aynı anahtar ikinci kez düşmez). */
  async debitWalletUnlocked(uid: number, amount: number, key: string): Promise<'ok' | 'dup' | 'insufficient'> {
    const seen: Record<string, 1> = (await this.store.kvGet(`wkeys:${uid}`)) || {}; if (seen[key]) return 'dup'; const w = await this.wallet(uid); if (!Number.isSafeInteger(amount) || amount <= 0 || w.balance < amount) return 'insufficient';
    w.balance -= amount; w.earned = Math.min(w.earned, w.balance); seen[key] = 1; await this.putWallet(uid, w); await this.store.kvPut(`wkeys:${uid}`, seen); return 'ok';
  }
  /** Kişisel ödeme (YZ oyuncusu alımı vb.; para yakılır, kasaya/başkasına gitmez): oyuncunun açık onayıyla önce sunucuya senkronlanmış oyun parasından (profil bakiyesi), kalanı online cüzdan bakiyesinden düşer.
   *  Profil bakiyesi hemen düşürülür (aynı bakiye iki kez harcanamaz); istemci aynı tutarı yerel bakiyesinden düşer. İdempotent anahtar. */
  async debitPersonalUnlocked(uid: number, amount: number, key: string): Promise<{ r: 'ok' | 'dup' | 'insufficient'; fromBank: number }> {
    const seen: Record<string, 1> = (await this.store.kvGet(`wkeys:${uid}`)) || {}; if (seen[key]) return { r: 'dup', fromBank: 0 }; if (!Number.isSafeInteger(amount) || amount <= 0) return { r: 'insufficient', fromBank: 0 };
    const w = await this.wallet(uid); const pm = await spendableGold(this.store, uid); /* V4.3.125: karantinadaki Altın bağışlanamaz */ const fromBank = Math.min(amount, pm), fromW = amount - fromBank;
    if (w.balance < fromW) return { r: 'insufficient', fromBank: 0 };
    if (fromBank > 0 && !(await debitTrust(this.store, uid, fromBank))) return {r:'insufficient',fromBank:0};
    if (fromBank > 0) { await this.store.kvUpdate<any>(`prof:${uid}`, (cur) => ({ ...(cur || {}), money: Math.max(0, Math.floor(Number(cur?.money) || 0) - fromBank) })); }
    if (fromW > 0) { w.balance -= fromW; w.earned = Math.min(w.earned, w.balance); await this.putWallet(uid, w); }
    seen[key] = 1; await this.store.kvPut(`wkeys:${uid}`, seen); return { r: 'ok', fromBank };
  }
  /** Kazanılmış (turnuva/ödül) oyun TL'si: bağış sayılabilir. Yönetici düzeltmesi 'earned' değildir. */
  async creditWallet(uid: number, amount: number, origin: 'earned' | 'admin', key: string, diamonds = 0) {
    return this.lock(async () => { const seen: Record<string, 1> = (await this.store.kvGet(`wkeys:${uid}`)) || {}; if (seen[key]) return false; const w = await this.wallet(uid); w.balance += amount; if (origin === 'earned') w.earned += Math.max(0, amount); w.diamonds += diamonds; if (w.balance < 0) return false; if (w.earned > w.balance) w.earned = w.balance; seen[key] = 1; await this.store.kvPut(`wkeys:${uid}`, seen); await this.putWallet(uid, w); return true; });
  }

  // ---------------------------------------------------------------- klan kayıtları
  /** Savaş/turnuva servisleri için: kilit altında klan okuma/yazma ve ödül yatırma. */
  async savePublic(c: Clan) { await this.putClan(c); }
  /** 22/64: klan stadyumu gibi modüller için kasadan düşüm (yetki/oy kontrolü çağıran modüldedir; ek olarak %10 rezerv tabanı korunur). */
  async debitPublic(c: Clan, amount: number, key: string, ref: string, note: string, opts: { reserve?: boolean; actor?: number | null } = {}): Promise<'ok' | 'dup' | 'insufficient' | 'invalid' | 'reserve_floor'> {
    if (opts.reserve !== false && c.balance - amount < Math.floor(c.balance * 0.1)) return 'reserve_floor'; const r = await this.post(c, { dir: 'out', source: 'expense', amount, actor: opts.actor ?? null, ref, key, note }); return typeof r === 'string' ? r : 'ok';
  }
  /** Kasa harcama oylaması geçince (veya geçmeden) stadyum işlemini uygulayan kanca (clanStadium.ts bağlar). */
  stadiumHook?: (c: Clan, p: Proposal) => Promise<boolean>;
  facilityHook?: (c: Clan, p: Proposal) => Promise<boolean>;
  /** Tek klan karşılaşması/final için tek etkinlik geliri (lock-free; savaş/turnuva kilidi altında çağrılır). */
  stadiumEvent?: (clanId: number, key: string, ctx: StadEvCtx) => Promise<number>;
  async creditPublic(c: Clan, amount: number, key: string, ref: string, note: string, source: LedgerSource = 'task') { const r = await this.post(c, { dir: 'in', source, amount, actor: null, ref, key, note }); return typeof r === 'string' ? 0 : amount; }
  async rollPublic(c: Clan) { await this.roll(c); }
  private async getClan(id: number): Promise<Clan | undefined> { return this.store.kvGet(`clan:${id}`); }
  private async putClan(c: Clan) { await this.store.kvPut(`clan:${c.id}`, c); }
  /** Bireysel haftalık puan (galibiyet sayısı); haftalık sıralamada kullanılır. */
  async bumpUserWeek(uid: number, pts: number) { if (pts > 0) { const l = await this.hrecs(uid); const r = [...l].reverse().find((x) => !x.leftAt); if (r) { r.pts = (r.pts || 0) + pts; await this.store.kvPut(`clanhist:${uid}`, l); } } const wk = S.weekKey(this.now()); const cur = ((await this.store.kvGet(`userweek:${uid}`)) as { key: number; pts: number } | undefined); const v = cur && cur.key === wk ? cur : { key: wk, pts: 0 }; v.pts += pts; await this.store.kvPut(`userweek:${uid}`, v); }
  /** Haftalık sıralama kapanışı: geçen haftanın klan ve bireysel ilk 10'u belirlenir; efektler (altın/gümüş/bronz…) tam bir hafta sahipte kalır, sonra yeni sıralamaya geçer. Aynı hafta için tekrar çalışması ek etki yaratmaz. */
  async closeRankWeek(curWeek: number): Promise<{ week: number; clans: number; users: number } | null> {
    return this.lock(async () => {
      const prev = curWeek - 1; const done = await this.store.kvGet('rank:closed') as number | undefined; if (done && done >= curWeek) return null;
      const t = this.now(); const clans = (await this.listClans()).filter((c) => c.week.key === prev && c.week.wins > 0).sort((a, b) => b.week.wins - a.week.wins || a.id - b.id);
      const uidsAll = new Set<number>(); const nameOf: Record<number, string> = {}; for (const c of await this.listClans()) for (const m of Object.values(c.members)) { uidsAll.add(m.userId); nameOf[m.userId] = m.name; }
      const users: { userId: number; pts: number }[] = []; for (const uid of uidsAll) { const v = (await this.store.kvGet(`userweek:${uid}`)) as { key: number; pts: number } | undefined; if (v && v.key === prev && v.pts > 0) users.push({ userId: uid, pts: v.pts }); }
      users.sort((a, b) => b.pts - a.pts || a.userId - b.userId);
      const clanRank = new Map(clans.map((c, i) => [c.id, i + 1])); const userRank = new Map(users.map((u, i) => [u.userId, i + 1]));
      for (const c of await this.listClans()) { const r = clanRank.get(c.id); const eff = r && r <= 10 ? { kind: S.effectForRank(r), tournament: 'weekly-clan', rank: r, from: t } : undefined; const fresh = S.supersedeEffects(c.effects, 'weekly-clan', eff); if (JSON.stringify(fresh) !== JSON.stringify(c.effects)) { c.effects = fresh; await this.putClan(c); }
        for (const m of Object.values(c.members)) { const ue = ((await this.store.kvGet(`effects:${m.userId}`)) as S.Effect[] | undefined) || []; const nx = S.supersedeEffects(ue, 'weekly-clan', eff); if (JSON.stringify(nx) !== JSON.stringify(ue)) await this.store.kvPut(`effects:${m.userId}`, nx); } }
      for (const uid of uidsAll) { const r = userRank.get(uid); const eff = r && r <= 10 ? { kind: S.effectForRank(r), tournament: 'weekly-user', rank: r, from: t } : undefined; const ue = ((await this.store.kvGet(`effects:${uid}`)) as S.Effect[] | undefined) || []; const nx = S.supersedeEffects(ue, 'weekly-user', eff); if (JSON.stringify(nx) !== JSON.stringify(ue)) await this.store.kvPut(`effects:${uid}`, nx); }
      const board = { week: prev, closedAt: t, clans: clans.slice(0, 10).map((c, i) => ({ rank: i + 1, id: c.id, name: c.name, score: c.week.wins })), users: users.slice(0, 10).map((u, i) => ({ rank: i + 1, userId: u.userId, name: nameOf[u.userId] || '?', score: u.pts })) };
      await this.store.kvPut('rank:weekly', board); await this.store.kvPut('rank:closed', curWeek); return { week: prev, clans: clans.length, users: users.length };
    });
  }
  /** Canlı haftalık sıralama (ilk 10): giriş ekranı ve sıralamalarla aynı tablo. */
  liveWeek?: () => Promise<any>;
  async weeklyBoard() { return ((await this.store.kvGet('rank:weekly')) as any) || { week: 0, clans: [], users: [] }; }
  async clanIdOf(uid: number): Promise<number | undefined> { return this.store.kvGet(`userclan:${uid}`); }
  async clanOf(uid: number) { const id = await this.clanIdOf(uid); return id ? this.getClan(id) : undefined; }
  async getPublic(id: number) { return this.getClan(id); }
  /** Yönetici: klan adı/etiketi değiştirme (benzersizlik korunur). */
  // ───────── V4.0.7 Aşama 17: Admin oyuncu detayından klan yönetimi (hepsi gerekçeli, denetim kayıtlı; klan içi roller global yetki DEĞİLDİR) ─────────
  /** Oyuncunun klanı: yalnız KAYITLI alanlar (olmayan alan uydurulmaz → null). */
  async adminClanView(uid: number) { const c = await this.clanOf(uid); return c ? this.adminClanViewC(c) : null; }
  async adminClanViewById(id: number) { const c = await this.getClan(id); return c ? this.adminClanViewC(c) : null; }
  async adminClanViewC(c: Clan) {
    const doc = await this.ledgerDoc(c.id);
    return { id: c.id, name: c.name, tag: c.tag, crest: c.crest, desc: c.desc, createdAt: c.createdAt, leaderId: c.leaderId, centerLevel: c.centerLevel, capacity: (await this.centerInfo(c)).cap, xp: c.xp, prestige: c.prestige, balance: c.balance, joinMode: c.joinMode, minLevel: c.minLevel, applications: c.applications.length, memberCount: Object.keys(c.members).length, stats: c.stats,
      members: Object.values(c.members).map((m) => ({ userId: m.userId, name: m.name, role: m.role, joinedAt: m.joinedAt, lastActive: m.lastActive })).sort((a, b) => S.ROLE_RANK[b.role] - S.ROLE_RANK[a.role] || a.joinedAt - b.joinedAt),
      ledger: doc.entries.slice(-20).reverse().map((e) => ({ id: e.id, ts: e.ts, dir: e.dir, source: e.source, amount: e.amount, prev: e.prev, next: e.next, actor: e.actor, note: e.note })) };
  }
  async adminClanAudit(clanId: number): Promise<any[]> { return (await this.auditLog()).filter((a: any) => a?.detail?.clanId === clanId || a?.clanId === clanId).slice(-50).reverse(); }
  /** V4.3.56: profil taşımada kaynağın klan üyeliği (başkansa başkanlık) hedef hesaba geçer; kaynak klandan çıkar. Hedef başka klandaysa dokunulmaz. */
  async adminTransferMembership(by: string, fromUid: number, toUid: number, toName: string, reason: string): Promise<{ note?: string; info?: any } | undefined> {
    return this.lock(async () => {
      const id = await this.clanIdOf(fromUid); if (!id) return undefined; const c = await this.getClan(id); if (!c || !c.members[fromUid]) return undefined; const m0 = c.members[fromUid];
      const info = { clanId: c.id, name: c.name, tag: c.tag, level: c.centerLevel, members: Object.keys(c.members).length, role: m0.role, wasLeader: c.leaderId === fromUid, fromName: m0.name };
      const tc = await this.clanIdOf(toUid); if (tc && tc !== c.id) return { info: { ...info, moved: false }, note: `klan: [${c.tag}] ${c.name} (Sv ${c.centerLevel}) aktarılamadı — hedef hesap başka bir klanda` };
      if (!tc) { c.members[toUid] = { userId: toUid, name: toName, role: m0.role, joinedAt: m0.joinedAt, lastActive: this.now() }; await this.store.kvPut(`userclan:${toUid}`, c.id); }
      else if (c.members[toUid]) c.members[toUid].role = S.ROLE_RANK[c.members[toUid].role] >= S.ROLE_RANK[m0.role] ? c.members[toUid].role : m0.role;
      if (c.leaderId === fromUid) { c.leaderId = toUid; c.members[toUid].role = 'leader'; }
      delete c.members[fromUid]; await this.store.kvDel(`userclan:${fromUid}`); await this.putClan(c);
      await this.audit(by, 'admin_clan_transfer', { clanId: c.id, from: fromUid, to: toUid, leader: info.wasLeader, reason: reason.slice(0, 200) }); await this.news(c.id, info.wasLeader ? 'leader_changed' : 'role_change', { uid: toUid });
      return { info: { ...info, moved: true }, note: `klan: [${c.tag}] ${c.name} (Sv ${c.centerLevel}, ${info.members} üye) — ${info.wasLeader ? 'başkanlık' : 'üyelik'} #${toUid} hesabına aktarıldı` };
    });
  }
  /** V4.3.58: yönetici klan gelişim/arma düzeltmesi. Merkez seviyesi düşürülürse üye sayısı yeni kapasiteyi aşamaz; her değişiklik sebep + önce/sonra ile denetim kaydına yazılır. */
  async adminSetStats(by: string, clanId: number, p: { centerLevel?: number; xp?: number; prestige?: number; crest?: string }, reason: string): Promise<{ ok: true; diff: Record<string, [unknown, unknown]> } | Err> {
    if (!reason || reason.trim().length < 3) return { error: 'reason_required' };
    return this.lock(async () => { const c = await this.getClan(clanId); if (!c) return { error: 'not_found' }; const cfg = await this.cfg(); const diff: Record<string, [unknown, unknown]> = {};
      if (p.centerLevel !== undefined && p.centerLevel !== c.centerLevel) { const lv = p.centerLevel; if (!Number.isInteger(lv) || lv < 1 || lv > cfg.center.maxLevel) return { error: 'invalid' }; if (Object.keys(c.members).length > S.memberCap(lv, cfg)) return { error: 'over_capacity' }; diff.centerLevel = [c.centerLevel, lv]; c.centerLevel = lv; }
      if (p.xp !== undefined && p.xp !== c.xp) { if (!Number.isSafeInteger(p.xp) || p.xp < 0 || p.xp > 1e9) return { error: 'invalid' }; diff.xp = [c.xp, p.xp]; c.xp = p.xp; }
      if (p.prestige !== undefined && p.prestige !== c.prestige) { if (!Number.isSafeInteger(p.prestige) || p.prestige < 0 || p.prestige > 1e9) return { error: 'invalid' }; diff.prestige = [c.prestige, p.prestige]; c.prestige = p.prestige; }
      if (p.crest !== undefined && p.crest !== c.crest) { if (!/^(0[1-9]|1[0-9]|20)$/.test(p.crest)) return { error: 'invalid_crest' }; diff.crest = [c.crest, p.crest]; c.crest = p.crest; }
      if (!Object.keys(diff).length) return { error: 'no_change' }; await this.putClan(c); await this.audit(by, 'admin_clan_stats', { clanId, diff, reason: reason.slice(0, 200) }); return { ok: true as const, diff }; });
  }
  /** V4.3.58: yönetici, klansız bir oyuncuyu klana ekler (kapasite ve tek-klan kuralı korunur). */
  async adminAddMember(by: string, clanId: number, uid: number, role: S.Role, reason: string): Promise<{ ok: true } | Err> {
    if (!reason || reason.trim().length < 3) return { error: 'reason_required' }; if (!['deputy', 'officer', 'member'].includes(role)) return { error: 'invalid' };
    const u: any = await this.store.byId(uid); if (!u) return { error: 'no_user' };
    return this.lock(async () => { const c = await this.getClan(clanId); if (!c) return { error: 'not_found' }; if (await this.clanIdOf(uid)) return { error: 'already_in_clan' }; if (Object.keys(c.members).length >= S.memberCap(c.centerLevel, await this.cfg())) return { error: 'full' };
      const nm = this.names ? await this.names.name(uid, String(u.username || u.name || `#${uid}`)) : String(u.username || u.name || `#${uid}`); c.members[uid] = { userId: uid, name: nm, role, joinedAt: this.now(), lastActive: this.now() }; await this.store.kvPut(`userclan:${uid}`, c.id); await this.putClan(c);
      await this.audit(by, 'admin_clan_add', { clanId, uid, role, reason: reason.slice(0, 200) }); await this.news(c.id, 'member_join', { uid }); return { ok: true as const }; });
  }
  /** Lider devri: yeni lider MEVCUT üye olmalı; eski lider yardımcı olur; tek lider kuralı korunur. */
  async adminSetLeader(by: string, clanId: number, target: number, reason: string): Promise<{ ok: true; before: number; after: number } | Err> {
    if (!reason || reason.trim().length < 3) return { error: 'reason_required' };
    return this.lock(async () => { const c = await this.getClan(clanId); if (!c) return { error: 'not_found' }; if (!c.members[target]) return { error: 'not_member' }; if (c.leaderId === target) return { error: 'already_leader' };
      const before = c.leaderId; if (c.members[before]) c.members[before].role = 'deputy'; c.members[target].role = 'leader'; c.leaderId = target; await this.putClan(c); await this.audit(by, 'admin_clan_leader', { clanId, before, after: target, reason: reason.slice(0, 200) }); await this.news(c.id, 'leader_changed', { uid: target }); return { ok: true as const, before, after: target }; });
  }
  async adminSetRole(by: string, clanId: number, target: number, role: S.Role, reason: string): Promise<{ ok: true; before: string; after: string } | Err> {
    if (!reason || reason.trim().length < 3) return { error: 'reason_required' }; if (role === 'leader') return { error: 'use_set_leader' };
    return this.lock(async () => { const c = await this.getClan(clanId); if (!c) return { error: 'not_found' }; const m = c.members[target]; if (!m) return { error: 'not_member' }; if (c.leaderId === target) return { error: 'leader_role_fixed' }; const before = m.role; if (before === role) return { error: 'no_change' }; m.role = role; if (!S.can(role, 'invite')) await this.ap.revokeIssuer(c.id, target, 0); await this.putClan(c); await this.audit(by, 'admin_clan_role', { clanId, target, before, after: role, reason: reason.slice(0, 200) }); return { ok: true as const, before, after: role }; });
  }
  async adminKick(by: string, clanId: number, target: number, reason: string): Promise<{ ok: true } | Err> {
    if (!reason || reason.trim().length < 3) return { error: 'reason_required' };
    return this.lock(async () => { const c = await this.getClan(clanId); if (!c || !c.members[target]) return { error: 'not_found' }; if (c.leaderId === target) return { error: 'cannot_kick_leader' }; await this.histClose(c, target, 'removed'); delete c.members[target]; await this.store.kvDel(`userclan:${target}`); await this.store.kvPut(`leftat:${target}`, this.now()); await this.ap.revokeIssuer(c.id, target, 0); await this.putClan(c); await this.news(c.id, 'member_kick', { uid: target }); await this.audit(by, 'admin_clan_kick', { clanId, target, reason: reason.slice(0, 200) }); return { ok: true as const }; });
  }
  /** Kasa düzeltmesi: delta ≠ 0; negatif bakiyeye düşemez; değişmez defterde 'admin' kaynağıyla; aynı key tekrar işlenmez. Önceki/sonraki değer döner. */
  async adminAdjustBalance(by: string, clanId: number, delta: number, reason: string, key: string): Promise<{ ok: true; before: number; after: number } | Err> {
    if (!reason || reason.trim().length < 3) return { error: 'reason_required' }; if (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 1e12) return { error: 'invalid' }; if (!/^[\w.:-]{6,80}$/.test(key || '')) return { error: 'invalid_key' };
    return this.lock(async () => { const c = await this.getClan(clanId); if (!c) return { error: 'not_found' }; const before = c.balance; if (before + delta < 0) return { error: 'would_go_negative' };
      const r = await this.post(c, { dir: delta > 0 ? 'in' : 'out', source: 'admin', amount: Math.abs(delta), actor: null, ref: `admin:${by}`, key: `adm:${key}`, note: reason.slice(0, 200) }); if (r === 'dup') return { error: 'duplicate' }; if (typeof r === 'string') return { error: r };
      await this.audit(by, 'admin_clan_balance', { clanId, before, after: c.balance, delta, reason: reason.slice(0, 200) }); return { ok: true as const, before, after: c.balance }; });
  }
  async adminSetInfo(by: string, clanId: number, p: { desc?: string; minLevel?: number; joinMode?: 'open' | 'approval' | 'invite' }, reason: string): Promise<{ ok: true; diff: Record<string, [unknown, unknown]> } | Err> {
    if (!reason || reason.trim().length < 3) return { error: 'reason_required' };
    return this.lock(async () => { const c = await this.getClan(clanId); if (!c) return { error: 'not_found' }; const diff: Record<string, [unknown, unknown]> = {};
      if (p.desc !== undefined) { const v = String(p.desc).slice(0, 250); if (v !== c.desc) { diff.desc = [c.desc, v]; c.desc = v; } } if (p.minLevel !== undefined) { const v = Math.max(0, Math.min(100, Math.round(Number(p.minLevel) || 0))); if (v !== c.minLevel) { diff.minLevel = [c.minLevel, v]; c.minLevel = v; } }
      if (p.joinMode !== undefined) { if (!['open', 'approval', 'invite'].includes(p.joinMode)) return { error: 'invalid' }; if (p.joinMode !== c.joinMode) { diff.joinMode = [c.joinMode, p.joinMode]; c.joinMode = p.joinMode; } }
      if (!Object.keys(diff).length) return { error: 'no_change' }; await this.putClan(c); await this.audit(by, 'admin_clan_info', { clanId, diff, reason: reason.slice(0, 200) }); return { ok: true as const, diff }; });
  }
  async adminRename(id: number, name: string | undefined, tag: string | undefined, by: string, reason: string): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const c = await this.getClan(id); if (!c) return { error: 'not_found' }; const all = await this.listClans();
      if (name !== undefined) { const n = name.trim(); if (!/^[\p{L}\p{N} _.-]{3,20}$/u.test(n)) return { error: 'invalid' }; if (all.some((x) => x.id !== id && x.name.toLowerCase() === n.toLowerCase())) return { error: 'name_taken' }; c.name = n; }
      if (tag !== undefined) { const t = normTag(tag); if (!/^[A-Z0-9]{2,5}$/.test(t)) return { error: 'invalid' }; if (all.some((x) => x.id !== id && tagSkeleton(x.tag) === tagSkeleton(t))) return { error: 'tag_taken' }; c.tag = t; }
      await this.putClan(c); await this.store.kvPut(`clanrename:${this.now()}:${id}`, { id, name: c.name, tag: c.tag, by, reason, at: this.now() }); return { ok: true as const }; });
  }
  /** Klan adı/etiketi/arması: başkan Altın karşılığı değiştirir (sunucuda doğrulanır, ücret oyuncunun kendi bakiyesinden düşer). */
  async rebrandInfo(uid: number) { const c = await this.clanOf(uid); const last = c ? (((await this.store.kvGet(`clanbrand:${c.id}`)) as { at: number } | undefined)?.at || 0) : 0; return { ...Clan_REBRAND(), nextAt: last ? last + Clan_REBRAND().cooldownMs : 0, now: this.now() }; }
  async rebrand(uid: number, p: { name?: string; tag?: string; crest?: string }): Promise<{ ok: true; cost: number; fromBank: number } | Err> {
    return this.lock(async () => {
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; if (c.leaderId !== uid) return { error: 'forbidden' };
      const R = Clan_REBRAND(); const last = ((await this.store.kvGet(`clanbrand:${c.id}`)) as { at: number } | undefined)?.at || 0; if (last && this.now() - last < R.cooldownMs) return { error: 'rebrand_cooldown' };
      const all = await this.listClans(); let cost = 0; const next = { name: c.name, tag: c.tag, crest: c.crest };
      const nm = p.name !== undefined ? p.name.trim() : undefined; const tg = p.tag !== undefined ? normTag(p.tag) : undefined;
      if ((nm !== undefined && nm !== c.name) || (tg !== undefined && tg !== c.tag)) {
        if (nm !== undefined && nm !== c.name) { if (!/^[\p{L}\p{N} _.-]{3,20}$/u.test(nm)) return { error: 'invalid' }; if (all.some((x) => x.id !== c.id && x.name.toLowerCase() === nm.toLowerCase())) return { error: 'name_taken' }; next.name = nm; }
        if (tg !== undefined && tg !== c.tag) { const tc = tagCheck(tg); if (tc !== 'ok') return { error: tc === 'invalid' ? 'invalid' : 'tag_' + tc }; if (all.some((x) => x.id !== c.id && tagSkeleton(x.tag) === tagSkeleton(tg))) return { error: 'tag_taken' }; next.tag = tg; }
        cost += R.nameCost;
      }
      if (p.crest !== undefined && p.crest !== c.crest) { if (!/^(0[1-9]|1[0-9]|20)$/.test(p.crest)) return { error: 'invalid_crest' }; next.crest = p.crest; cost += R.crestCost; }
      if (cost <= 0) return { error: 'no_change' };
      const d = await this.debitPersonalUnlocked(uid, cost, `rebrand:${c.id}:${this.now()}`); if (d.r !== 'ok') return { error: 'insufficient' };
      c.name = next.name; c.tag = next.tag; c.crest = next.crest; await this.putClan(c); await this.store.kvPut(`clanbrand:${c.id}`, { at: this.now() });
      await this.store.kvPut(`clanrename:${this.now()}:${c.id}`, { id: c.id, name: c.name, tag: c.tag, by: `leader#${uid}`, reason: 'Altın karşılığı değişiklik', at: this.now(), cost });
      return { ok: true as const, cost, fromBank: d.fromBank };
    });
  }
  async listClans(): Promise<Clan[]> { return (await this.store.kvList('clan:')).map((x) => x.value as Clan).filter((c) => c && c.id); }
  /** Anahtar (idempotency) → kasa defteri işlem numarası; yoksa null. Salt okunur. */
  /** Bugünün (Türkiye günü) belirli referans önekli gelir toplamı. Günlük sınırların TEK kaynağı defterdir: ayrı sayaç tutulmadığı için yeniden başlatmada/yarım kalan işlemde sapma olmaz. */
  async inToday(clanId: number, prefix: string): Promise<number> { const l = (await this.ledgerDoc(clanId)).entries; const dk = S.istDay(this.now()); let t = 0; for (let i = l.length - 1; i >= 0 && S.istDay(l[i].ts) >= dk; i--) if (l[i].dir === 'in' && l[i].ref.startsWith(prefix)) t += l[i].amount; return t; }
  async ledgerIdOfKey(clanId: number, key: string): Promise<string | null> { const d = await this.ledgerDoc(clanId); return d.keys[key] || null; }
  private async ledgerDoc(id: number): Promise<LedgerDoc> { return (await this.store.kvGet(`clanledger:${id}`)) || { entries: [], keys: {} }; }

  /** Menajer seviyesi: istemci bildirimi (/api/me/level); oyun ilerlemesi sunucuya taşınınca otoriter olacak. */
  /** 15/64 klan XP: yalnız resmi sportif olaylardan, olay anahtarıyla tek sefer. Merkez seviyesinden bağımsızdır. */
  async addClanXp(clanId: number, amount: number, key: string): Promise<boolean> { return this.lock(() => this.addClanXpU(clanId, amount, key)); }
  /** Kilitsiz sürüm: savaş/turnuva kapanışı zaten klan kilidi altında çalışır. */
  async addClanXpU(clanId: number, amount: number, key: string): Promise<boolean> {
    if (amount <= 0 || !(await this.store.kvPutIfAbsent(`evt:cxp:${key}`, { at: this.now(), amount }))) return false;
    const c = await this.getClan(clanId); if (!c) return false; c.xp += amount; await this.putClan(c); return true;
  }
  async centerInfo(c: Clan) { const cfg = await this.cfg(); const lv = c.centerLevel; const max = lv >= cfg.center.maxLevel; return { level: lv, maxLevel: cfg.center.maxLevel, cap: S.memberCap(lv, cfg), nextCap: (cfg.centerLevels.find((x) => x > lv) ?? null) === null ? null : S.memberCap(cfg.centerLevels.find((x) => x > lv) as number, cfg), nextCapAt: cfg.centerLevels.find((x) => x > lv) ?? null, cost: max ? null : S.centerUpgradeCost(lv, cfg), xp: c.xp, minLevel: c.minLevel }; }
  /** Merkez geliştirme: yetki + kasadan atomik ödeme (idempotent anahtar: klan+hedef seviye) → seviye artar, kapasite buna göre genişler. */
  async upgradeCenter(uid: number): Promise<{ ok: true; level: number; cap: number; paid: number } | Err> {
    return this.lock(async () => {
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.can(c, uid, 'facility')) return { error: 'forbidden' };
      const cfg = await this.cfg(); if (c.centerLevel >= cfg.center.maxLevel) return { error: 'max_level' }; const cost = S.centerUpgradeCost(c.centerLevel, cfg); const lim = await this.finLimitCheck(c, uid, cost); if (lim) return lim; await this.roll(c);
      const r = await this.post(c, { dir: 'out', source: 'expense', amount: cost, actor: uid, ref: `center:${c.centerLevel + 1}`, key: `center:${c.id}:${c.centerLevel + 1}`, note: `Klan merkezi seviye ${c.centerLevel + 1}` });
      if (r === 'insufficient') return { error: 'insufficient_funds' }; if (r === 'dup') return { error: 'already_upgraded' }; if (typeof r === 'string') return { error: r };
      c.centerLevel += 1; await this.finLimitUse(c, uid, cost); await this.putClan(c); await this.news(c.id, 'center_upgrade', { level: c.centerLevel, from: c.centerLevel - 1, facility: 'Klan merkezi' }); return { ok: true as const, level: c.centerLevel, cap: S.memberCap(c.centerLevel, cfg), paid: cost };
    });
  }
  /** Menajer seviyesi: istemci yerel XP'sini bildirir; sunucu günlük en fazla `levelSyncDaily` XP'lik artışı kabul eder (anında yüksek seviye bildirimi etkisiz). */
  async syncLevel(uid: number, level: number, xp: number): Promise<{ level: number; accepted: number; gained: number }> {
    const reported = Math.min(S.totalXpToReach(level) + Math.max(0, xp), S.totalXpToReach(level + 1) - 1 > S.totalXpToReach(level) ? S.totalXpToReach(level + 1) - 1 : S.totalXpToReach(level)); /* XP bildirilen seviyenin bandında kalır */ const cfg = await this.cfg(); const day = S.istDay(this.now()); let gained = 0;
    const r = await this.store.kvUpdate(`mxp:${uid}`, (cur: any) => { const v = cur || { accepted: 0, day, dayGain: 0 }; if (v.day !== day) { v.day = day; v.dayGain = 0; } const room = Math.max(0, cfg.levelSyncDaily - v.dayGain); const add = Math.max(0, Math.min(reported - v.accepted, room)); gained = add; return { ...v, accepted: v.accepted + add, dayGain: v.dayGain + add }; });
    let lv = 1; while (S.totalXpToReach(lv + 1) <= (r as any).accepted) lv++; await this.store.kvPut(`level:${uid}`, lv); return { level: lv, accepted: (r as any).accepted, gained };
  }
  /** Yapay zekâ klanından dönüşen gerçek klanın GEÇERLİ bağı. Eşleme yalnız klanın kuruluş anında yazılmışsa geçerlidir;
   *  sonradan oluşmuş/eski/başka kimliğe ait eşleme yok sayılır (yeni klan başka klanın verisini devralamaz). */
  async origin(clanId: number): Promise<{ sid: string; logo: string; at: number } | null> {
    if (!(clanId > 0)) return null; const m = (await this.store.kvGet(`simclan:real:${clanId}`)) as { sid?: string; logo?: string; at?: number } | undefined; if (!m || !m.sid) return null;
    const c = await this.getPublic(clanId); if (!c) return null; const at = Number(m.at) || 0; if (!at || at < (c.createdAt || 0) || at - (c.createdAt || 0) > 10 * 60_000) return null;
    return { sid: m.sid, logo: m.logo || '', at };
  }
  /** Kalıcı bütünlük taraması: geçersiz (yetim/bayat) simclan:real:* eşlemelerini silmeden ayırır; kararsız kayıtları raporlar. İdempotent. */
  async repairOrigins(): Promise<{ checked: number; valid: number; separated: { clanId: number; sid: string; reason: string }[]; review: { clanId: number; note: string }[] }> {
    const out = { checked: 0, valid: 0, separated: [] as { clanId: number; sid: string; reason: string }[], review: [] as { clanId: number; note: string }[] };
    for (const x of await this.store.kvList('simclan:real:')) {
      const id = Number(String(x.key).split(':').pop()); const m: any = x.value; out.checked++; const c = await this.getPublic(id);
      if (!c) { await this.store.kvPut(`simclan:stale:${id}`, { ...m, reason: 'clan_missing', movedAt: this.now() }); await this.store.kvDel(x.key); out.separated.push({ clanId: id, sid: String(m?.sid || ''), reason: 'clan_missing' }); continue; }
      if (await this.origin(id)) { out.valid++; continue; }
      await this.store.kvPut(`simclan:stale:${id}`, { ...m, reason: 'mapping_not_at_creation', clanCreatedAt: c.createdAt, movedAt: this.now() }); await this.store.kvDel(x.key);
      out.separated.push({ clanId: id, sid: String(m?.sid || ''), reason: 'mapping_not_at_creation' });
      out.review.push({ clanId: id, note: `Klan ${c.name} (#${id}) başka bir klanın eşlemesini taşıyordu; eşleme ayrıldı. Klanın kendi savaş puanları korunur, yapay zekâ klanından gelen puanlar çıkarıldı.` });
    }
    return out;
  }
  async levelOf(uid: number): Promise<number> { return levelOf(this.store, uid); }
  async createClan(uid: number, uname0: string, p: { name: string; tag: string; desc?: string; crest?: string; joinMode?: Clan['joinMode'] }): Promise<Clan | Err> {
    const uname = this.names ? await this.names.name(uid, uname0) : uname0;
    return this.lock(async () => {
      if (await this.clanIdOf(uid)) return { error: 'already_in_clan' };
      const name = p.name.trim(), tag = normTag(p.tag); if (!/^[\p{L}\p{N} _.-]{3,20}$/u.test(name)) return { error: 'invalid' }; { const tc = tagCheck(tag); if (tc !== 'ok') return { error: tc === 'invalid' ? 'invalid' : 'tag_' + tc }; }
      const all = await this.listClans(); if (all.some((c) => c.name.toLowerCase() === name.toLowerCase())) return { error: 'name_taken' }; if (all.some((c) => tagSkeleton(c.tag) === tagSkeleton(tag))) return { error: 'tag_taken' };
      if ((await this.cdLeft(uid)) > 0) return { error: 'switch_cooldown' };
      /* Benzersiz, değişmez kimlik: sayaç mevcut en büyük kimliğin altına düşse bile hiçbir mevcut/bayat kimlik yeniden kullanılmaz */
      let nid = ((await this.store.kvGet('clannext')) as number | undefined) || 1; for (const o of all) if (o.id >= nid) nid = o.id + 1;
      while ((await this.getPublic(nid)) || (await this.store.kvGet(`simclan:real:${nid}`)) || (await this.store.kvGet(`warall:${nid}`))) nid++;
      await this.store.kvPut('clannext', nid + 1); const t = this.now();
      const c: Clan = { id: nid, name, tag, desc: (p.desc || '').slice(0, 250), crest: p.crest || 'c01', leaderId: uid, createdAt: t, centerLevel: 1, xp: 0, prestige: 10, motivation: 50, seen: [], fans: 1000, fanSeen: [], balance: 0,
        members: { [uid]: { userId: uid, name: uname, role: 'leader', joinedAt: t, lastActive: t } }, joinMode: p.joinMode || 'approval', minLevel: 0, applications: [], invites: [],
        ad: { month: S.monthKey(t), committed: 0, reserved: {}, views: {}, lifetimeViews: 0, lifetimeAmount: 0, byDay: {}, byWeek: {} },
        day: emptyDay(S.istDay(t)), week: { key: S.weekKey(t), wins: 0, winsPaid: false, taskPaid: 0 }, proposals: [], effects: [], stats: { wins: 0, draws: 0, losses: 0, streak: 0 } };
      await this.putClan(c); await this.store.kvPut(`userclan:${uid}`, nid); await this.histOpen(c, uid, t); await this.news(nid, 'member_join', { name: uname, founder: true }); return c;
    });
  }
  async join(uid: number, uname0: string, clanId: number, ctx?: { note?: unknown; chips?: unknown; code?: string; token?: string }): Promise<{ status: 'joined' | 'applied'; already?: boolean } | Err> {
    const uname = this.names ? await this.names.name(uid, uname0) : uname0;
    return this.lock(async () => {
      if (await this.clanIdOf(uid)) return { error: 'already_in_clan' };
      const c = await this.getClan(clanId); if (!c || !Object.keys(c.members).length) return { error: 'not_found' }; const cfg = await this.cfg(); await this.expireClan(c);
      if ((await this.cdLeft(uid)) > 0) return { error: 'switch_cooldown' };
      const nt = cleanNote(ctx?.note); if (!nt.ok) return { error: nt.error };
      if (nt.text) { const sc = screenMsg(nt.text); if (!sc.ok) return { error: 'note_blocked' }; nt.text = sc.text; }
      const chips = Array.isArray(ctx?.chips) ? [...new Set((ctx!.chips as unknown[]).filter((x): x is string => typeof x === 'string' && (CHIPS as readonly string[]).includes(x)))] : [];
      const lvl = Number(await this.store.kvGet(`level:${uid}`)) || 1; if ((c.minLevel || 0) > lvl) return { error: 'level_too_low' };
      const invited = c.invites.includes(uid); const old = await this.ap.rec(c.id, uid);
      if (old?.status === 'pending' && c.applications.includes(uid)) return { status: 'applied' as const, already: true };
      if (Object.keys(c.members).length + ((await this.seats?.(c.id)) || 0) >= S.memberCap(c.centerLevel, cfg)) return { error: 'clan_full' };
      const src = await this.sourceOf(c, uid, ctx); if ('error' in src) return src;
      const direct = c.joinMode === 'open' || invited || (c.joinMode === 'invite' && src.type !== 'search');
      if (c.joinMode === 'invite' && !direct) return { error: 'invite_only' };
      if (!direct) {
        if (old?.status === 'rejected' && old.retryAfter && old.retryAfter > this.now()) return { error: 'reapply_wait', retryAfter: old.retryAfter } as any;
        if ((await this.ap.pendingOf(uid)).length >= 5) return { error: 'too_many_pending' };
        if (!(await this.ap.rateOk(uid))) return { error: 'rate_limit' };
        const r = await this.ap.create(c.id, uid, uname, nt.text, chips, src); if (!c.applications.includes(uid)) c.applications.push(uid); await this.putClan(c); await this.applLog(uid, c.id, 'pending');
        if (src.type === 'personal' || src.type === 'general') await this.ap.attrApplied({ clanId: c.id, inviterId: src.inviterId || 0, inviterName: src.inviterName || '', applicantId: uid, applicantName: uname, kind: src.type, invId: src.invId!, appliedAt: r.createdAt });
        this.emit({ type: 'apply', clanId: c.id, uid, key: `apply:${r.id}` }); return { status: 'applied' as const };
      }
      const r = await this.ap.create(c.id, uid, uname, nt.text, chips, src); if (src.type === 'personal' || src.type === 'general') await this.ap.attrApplied({ clanId: c.id, inviterId: src.inviterId || 0, inviterName: src.inviterName || '', applicantId: uid, applicantName: uname, kind: src.type, invId: src.invId!, appliedAt: r.createdAt });
      await this.ap.close(c.id, uid, 'accepted'); return this.addMember(c, uid, uname, r);
    });
  }
  /** Kullanıcının başvuru geçmişi (kv appl:<uid>): bekleyen/onaylanan/reddedilen/geri çekilen. Klan başına tek kayıt, son 30. */
  private async applLog(uid: number, clanId: number, status: 'pending' | 'approved' | 'rejected' | 'withdrawn') {
    await this.store.kvUpdate(`appl:${uid}`, (cur: any[] | undefined) => { const l = (cur || []).filter((x) => x.clanId !== clanId); l.unshift({ clanId, status, at: this.now() }); return l.slice(0, 30); });
  }
  /** Üye satırı için gerçek sunucu verisi: menajer seviyesi + heartbeat (son 2 dk içinde görülen = çevrimiçi). */
  stats?: import('./clanStats').ClanStats;
  async memberMeta(uid: number) { const seen = Number(await this.store.kvGet(`seen:${uid}`)) || 0; return { seen, level: Number(await this.store.kvGet(`level:${uid}`)) || 1, online: this.now() - seen < 120_000 }; }
  async myApplications(uid: number) {
    const out: any[] = []; const seen = new Set<number>();
    for (const r of await this.ap.mine(uid)) { const c = await this.getClan(r.clanId); let st: string = r.status; if (st === 'pending' && r.expiresAt <= this.now()) st = 'expired'; if (st === 'pending' && c && !c.applications.includes(uid)) st = 'closed'; seen.add(r.clanId);
      out.push({ clanId: r.clanId, status: st, at: r.createdAt, note: r.note, chips: r.chips, source: r.source.type === 'personal' ? { type: 'personal', inviterName: r.source.inviterName } : { type: r.source.type }, reason: r.reason || '', decidedAt: r.decidedAt || 0, expiresAt: r.expiresAt, retryAfter: r.retryAfter || 0, name: c?.name || '—', tag: c?.tag || '', crest: c?.crest || '', exists: !!c }); }
    for (const a of ((await this.store.kvGet(`appl:${uid}`)) as any[] | undefined) || []) { if (seen.has(a.clanId)) continue; const c = await this.getClan(a.clanId); out.push({ ...a, note: '', chips: [], source: { type: 'search' }, reason: '', name: c?.name || '—', tag: c?.tag || '', crest: c?.crest || '', exists: !!c }); }
    return out.sort((x, y) => y.at - x.at);
  }
  async withdraw(uid: number, clanId: number): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const c = await this.getClan(clanId); if (!c || !c.applications.includes(uid)) return { error: 'no_application' }; c.applications = c.applications.filter((x) => x !== uid); await this.putClan(c); await this.applLog(uid, c.id, 'withdrawn'); await this.ap.close(c.id, uid, 'withdrawn'); return { ok: true as const }; });
  }
  /** Keşfet: Türkçe karakter uyumlu arama (ad/TAG), filtre, sıralama, sayfalama. Sıra = tüm klanlar içinde prestij sırası (filtreden bağımsız). */
  /** Aşama 91: simülasyon klan kaynağı (aynı veri Keşfet/Sıralama/giriş ekranında). */
  sim?: { list(uid: number): Promise<any[]>; mine(uid: number): Promise<any[]> };
  /** Haftalık genel klan sıralaması (puan + sıra): klan listesi/profili giriş ekranıyla aynı veriyi gösterir. Bağlı değilse prestij kullanılır. */
  weekOf?: () => Promise<Map<number, { rank: number; score: number }>>;
  /** V4.3.236: "Puanlar hesaplanıyor" penceresi açık mı? Açıkken klan listesi/profilinde haftalık sıra ve puan verilmez (puanlar arkada işlenmeye devam eder). */
  calcOn?: () => boolean;
  async discover(uid: number, q: { q?: string; filter?: string; sort?: string; page?: number; limit?: number; minLevel?: number; freeOnly?: boolean; onlyId?: number }) {
    const calc = !!this.calcOn?.(); const cfg = await this.cfg(); const all = (await this.listClans()).filter((c) => Object.keys(c.members).length);
    const wkm = this.weekOf ? await this.weekOf().catch(() => null) : null; const wkp = (c: Clan) => wkm?.get(c.id)?.score ?? 0;
    const rankOf = new Map(all.slice().sort((a, b) => wkp(b) - wkp(a) || b.prestige - a.prestige || a.id - b.id).map((c, i) => [c.id, i + 1] as [number, number]));
    const fold = (x: string) => x.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');
    const nq = fold((q.q || '').trim()); const mine = await this.clanIdOf(uid);
    const aiSeats = new Map<number, number>(); if (this.seats) for (const c of all) aiSeats.set(c.id, (await this.seats(c.id)) || 0);
    let l = all.map((c) => { const n = Object.keys(c.members).length + (aiSeats.get(c.id) || 0), cap = S.memberCap(c.centerLevel, cfg); return { id: c.id, name: c.name, tag: c.tag, crest: c.crest, desc: c.desc, joinMode: c.joinMode, minLevel: c.minLevel || 0, level: c.centerLevel, memberCount: n, cap, full: n >= cap, points: wkm ? wkp(c) : Math.round(c.prestige), prestige: Math.round(c.prestige), wins: c.stats?.wins || 0, rank: wkm ? (wkm.get(c.id)?.rank ?? 0) : rankOf.get(c.id)!, ranked: wkm ? wkm.has(c.id) : true, rankStatus: !calc && wkm && !wkm.has(c.id) ? 'Yeni Klan' : undefined, ...(calc ? { calculating: true } : {}), applied: c.applications.includes(uid), mine: mine === c.id }; });
    if (q.onlyId) l = l.filter((c) => c.id === q.onlyId); else if (nq) l = l.filter((c) => fold(c.name).includes(nq) || fold(c.tag).includes(nq));
    const f = q.filter || 'all'; if (f === 'open') l = l.filter((c) => c.joinMode === 'open'); else if (f === 'approval') l = l.filter((c) => c.joinMode === 'approval'); if (q.freeOnly) l = l.filter((c) => !c.full); if (q.minLevel) l = l.filter((c) => c.level >= q.minLevel!);
    const so = q.sort || 'points'; l.sort((a, b) => (so === 'level' ? b.level - a.level : so === 'members' ? b.memberCount - a.memberCount : so === 'wins' ? b.wins - a.wins : so === 'name' ? a.name.localeCompare(b.name, 'tr') : b.points - a.points || b.prestige - a.prestige) || a.id - b.id);
    const limit = Math.min(50, Math.max(1, q.limit || 20)), pages = Math.max(1, Math.ceil(l.length / limit)), page = Math.min(pages, Math.max(1, q.page || 1));
    return { items: l.slice((page - 1) * limit, page * limit), total: l.length, page, pages, ...(calc ? { calculating: true } : {}) };
  }
  private async addMember(c: Clan, uid: number, uname: string, rec?: AppRec) {
    if (c.applications.includes(uid)) await this.applLog(uid, c.id, 'approved');
    c.members[uid] = { userId: uid, name: uname, role: 'member', joinedAt: this.now(), lastActive: this.now() }; await this.histOpen(c, uid, this.now()); c.applications = c.applications.filter((x) => x !== uid); c.invites = c.invites.filter((x) => x !== uid);
    await this.putClan(c); await this.store.kvPut(`userclan:${uid}`, c.id);
    rec = rec || (await this.ap.rec(c.id, uid)); const inv = rec?.source?.type === 'personal' ? rec.source : undefined;
    if (rec) { const at = await this.ap.attrJoined(c.id, uid, rec.createdAt); if (inv && at && !at.first) { /* tekrar katılım: yeni davet başarısı üretmez */ } }
    // diğer klanlardaki bekleyen başvurular kapatılır (tek aktif üyelik)
    for (const o of await this.ap.pendingOf(uid)) { if (o.clanId === c.id) continue; await this.ap.close(o.clanId, uid, 'closed'); const oc = await this.getClan(o.clanId); if (oc) { oc.applications = oc.applications.filter((x) => x !== uid); await this.putClan(oc); } }
    await this.news(c.id, 'member_join', inv ? { name: uname, inviter: inv.inviterName, inviterId: inv.inviterId } : { name: uname });
    if (inv?.inviterId) { const att = (await this.ap.attrs(c.id)).find((x) => x.applicantId === uid && x.joinedAt && x.first); if (att) this.emit({ type: 'inviteJoin', clanId: c.id, uid, inviterId: inv.inviterId, key: `invjoin:${att.id}` }); }
    return { status: 'joined' as const };
  }
  async approve(actor: number, target: number, accept: boolean, reason?: string): Promise<{ ok: true } | Err> {
    return this.lock(async () => {
      const c = await this.clanOf(actor); if (!c) return { error: 'no_clan' }; if (!this.can(c, actor, 'approve')) return { error: 'forbidden' };
      await this.expireClan(c); if (!c.applications.includes(target)) return { error: 'no_application' };
      const by = { id: actor, name: c.members[actor].name }; let why = ''; if (reason) { const sc = screenMsg(String(reason).slice(0, 150)); if (!sc.ok) return { error: 'reason_blocked' }; why = sc.text; }
      if (!accept) { c.applications = c.applications.filter((x) => x !== target); await this.putClan(c); await this.applLog(target, c.id, 'rejected'); await this.ap.close(c.id, target, 'rejected', by, why); await this.ap.audit(c.id, actor, 'app_reject', { target }); this.emit({ type: 'decision', clanId: c.id, uid: target, actor, accepted: false, key: `dec:${c.id}:${target}:${this.now()}` }); return { ok: true as const }; }
      if (await this.clanIdOf(target)) { c.applications = c.applications.filter((x) => x !== target); await this.putClan(c); await this.ap.close(c.id, target, 'closed', by); return { error: 'already_in_clan' }; }
      const cfg = await this.cfg(); if (Object.keys(c.members).length + ((await this.seats?.(c.id)) || 0) >= S.memberCap(c.centerLevel, cfg)) return { error: 'clan_full' };
      const lvl = Number(await this.store.kvGet(`level:${target}`)) || 1; if ((c.minLevel || 0) > lvl) { c.applications = c.applications.filter((x) => x !== target); await this.putClan(c); await this.ap.close(c.id, target, 'closed', by); return { error: 'level_too_low' }; }
      const u = await this.store.byId(target); const rec = await this.ap.close(c.id, target, 'accepted', by, why);
      await this.addMember(c, target, u?.username || `u${target}`, rec); await this.ap.audit(c.id, actor, 'app_accept', { target }); this.emit({ type: 'decision', clanId: c.id, uid: target, actor, accepted: true, key: `dec:${c.id}:${target}:${this.now()}` }); return { ok: true as const };
    });
  }
  /** Klan profili: kiralık yapay zekâ takımlarının herkese açık kısa listesi. */
  aiList?: (clanId: number) => Promise<{ name: string; logo: string; power: number }[]>;
  async invite(actor: number, target: number): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const c = await this.clanOf(actor); if (!c) return { error: 'no_clan' }; if (!this.can(c, actor, 'invite')) return { error: 'forbidden' }; if (!c.invites.includes(target)) c.invites.push(target); await this.putClan(c); return { ok: true as const }; });
  }
  /** Aşama 37: klan bağı bitince eski üyelerle pazar engeli süresi başlar (gm:brk). */
  private async markBreak(uid: number, others: string[]) { const at = this.now(); for (const o of others.slice(0, 60)) { const b = Number(o); if (!b || b === uid) continue; await this.store.kvPut(`gm:brk:${uid < b ? `${uid}|${b}` : `${b}|${uid}`}`, { at }); } }
  // V4.3.15 (Aşama 25): gönüllü ayrılışta klan değiştirme bekleme süresi. Sunucu saatiyle; istemci saati/cihaz/oturum etkilemez.
  async cdCfg(): Promise<{ enabled: boolean; minutes: number }> { const v = (await this.store.kvGet('clancd:cfg')) as any; return { enabled: v?.enabled !== false, minutes: Math.min(1440, Math.max(1, Math.round(Number(v?.minutes) || 60))) }; }
  async cdSetCfg(p: { enabled?: boolean; minutes?: number }, who: string): Promise<{ ok: true; cfg: { enabled: boolean; minutes: number } } | Err> { const c = await this.cdCfg(); if (typeof p.enabled === 'boolean') c.enabled = p.enabled; if (p.minutes !== undefined) { const m = Math.round(Number(p.minutes)); if (!(m >= 1 && m <= 1440)) return { error: 'invalid' }; c.minutes = m; } await this.store.kvPut('clancd:cfg', c); await this.store.kvPut(`clancd:log:${this.now()}`, { who, c }); return { ok: true as const, cfg: c }; }
  private async cdStart(uid: number, clanId: number) { if (uid <= 0) return; const c = await this.cdCfg(); if (!c.enabled) return; await this.store.kvPut(`clancd:u:${uid}`, { at: this.now(), until: this.now() + c.minutes * 60_000, clanId, notified: false }); }
  /** Kalan bekleme (ms); sistem kapalıysa veya süre dolduysa 0. */
  async cdLeft(uid: number): Promise<number> { if (uid <= 0) return 0; const v = (await this.store.kvGet(`clancd:u:${uid}`)) as { until: number } | undefined; if (!v) return 0; if (!(await this.cdCfg()).enabled) return 0; return Math.max(0, v.until - this.now()); }
  async cdInfo(uid: number) { const left = await this.cdLeft(uid); const v = (await this.store.kvGet(`clancd:u:${uid}`)) as any; return { active: left > 0, leftMs: left, until: left > 0 ? v.until : 0, serverNow: this.now(), clanId: left > 0 ? v.clanId : 0, ...(await this.cdCfg()) }; }
  async cdClear(uid: number): Promise<boolean> { const v = await this.store.kvGet(`clancd:u:${uid}`); if (!v) return false; await this.store.kvDel(`clancd:u:${uid}`); return true; }
  /** Süresi biten oyunculara tek seferlik bildirim. */
  async cdTick(notify: (uid: number) => Promise<void>): Promise<number> { let n = 0; for (const e of await this.store.kvList('clancd:u:')) { const v = e.value as any; if (!v || v.notified || v.until > this.now()) continue; const uid = Number(String(e.key).split(':').pop()); await this.store.kvPut(`clancd:u:${uid}`, { ...v, notified: true }); if ((await this.cdCfg()).enabled) { await notify(uid).catch(() => undefined); n++; } } return n; }
  async leave(uid: number): Promise<{ ok: true } | Err> {
    return this.lock(async () => {
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' };
      if (c.leaderId === uid && Object.keys(c.members).length > 1) return { error: 'transfer_leadership_first' };
      await this.markBreak(uid, Object.keys(c.members)); await this.histClose(c, uid, 'left'); delete c.members[uid]; await this.store.kvDel(`userclan:${uid}`); await this.store.kvPut(`leftat:${uid}`, this.now()); await this.cdStart(uid, c.id); await this.ap.revokeIssuer(c.id, uid, uid);
      if (!Object.keys(c.members).length) { c.balance = c.balance; await this.putClan({ ...c, members: {} }); } else await this.putClan(c);
      await this.news(c.id, 'member_leave', { uid }); return { ok: true as const };
    });
  }
  async kick(actor: number, target: number): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const c = await this.clanOf(actor); if (!c || !c.members[target]) return { error: 'not_found' }; if (!this.can(c, actor, 'kick') || S.ROLE_RANK[c.members[actor].role] <= S.ROLE_RANK[c.members[target].role]) return { error: 'forbidden' };
      await this.markBreak(target, Object.keys(c.members)); await this.histClose(c, target, 'kicked'); delete c.members[target]; await this.store.kvDel(`userclan:${target}`); await this.store.kvPut(`leftat:${target}`, this.now()); await this.ap.revokeIssuer(c.id, target, actor); await this.putClan(c); await this.news(c.id, 'member_kick', { uid: target }); return { ok: true as const }; });
  }
  /** V4.3.167: rol ver/değiştir/al — YALNIZ başkan; kontenjan kilit içinde denetlenir (eşzamanlı atamalar aşamaz); başkanlık burada verilmez (ayrı devir akışı). Denetim kaydı tutulur. */
  async setRole(actor: number, target: number, role: S.Role): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const c = await this.clanOf(actor); if (!c || !c.members[target]) return { error: 'not_found' }; if (!this.can(c, actor, 'setRoles') || target === actor || c.leaderId !== actor) return { error: 'forbidden' };
      if ((role as string) === 'officer') role = 'mod'; if (role === 'leader') return this.transferLeaderLocked(c, actor, target, true, 'member'); if (!S.ASSIGNABLE.includes(role)) return { error: 'bad_role' }; if (c.members[target].role === 'leader') return { error: 'bad_target' };
      const old = S.normRole(c.members[target].role); const cap = S.ROLE_CAP[role]; if (cap !== undefined && old !== role) { const n = Object.values(c.members).filter((m) => (role === 'mod' ? S.normRole(m.role) === 'mod' || m.role === 'officer' : m.role === role)).length; if (n >= cap) return { error: 'role_full' }; }
      c.members[target].role = role; if (!S.can(role, 'invite')) await this.ap.revokeIssuer(c.id, target, actor); await this.putClan(c); await this.news(c.id, 'role_change', { uid: target, role }); await this.audit(String(actor), 'role', { clan: c.id, target, from: old, to: role, ok: true }); return { ok: true as const }; });
  }
  /** V4.3.167: başkanlık devri — açık onay + uygun aktif üye + tek atomik işlem; eski başkan varsayılan Üye olur; asla iki başkan/başkansız. */
  async transferLeader(actor: number, target: number, confirm: boolean, oldRole: S.Role = 'member'): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const c = await this.clanOf(actor); if (!c) return { error: 'forbidden' }; return this.transferLeaderLocked(c, actor, target, confirm, oldRole); });
  }
  private async transferLeaderLocked(c: Clan, actor: number, target: number, confirm: boolean, oldRole: S.Role): Promise<{ ok: true } | Err> {
    if (c.leaderId !== actor || c.members[actor]?.role !== 'leader') return { error: 'forbidden' }; if (confirm !== true) return { error: 'confirm_required' };
    if (target === actor || !(target > 0) || !c.members[target]) return { error: 'bad_target' }; if (!S.ASSIGNABLE.includes(oldRole)) return { error: 'bad_role' };
    if (oldRole !== 'member') { const cap = S.ROLE_CAP[oldRole]; const n = Object.values(c.members).filter((m) => m.role === oldRole).length - (c.members[target].role === oldRole ? 1 : 0); if (cap !== undefined && n >= cap) return { error: 'role_full' }; }
    c.members[target].role = 'leader'; c.members[actor].role = oldRole; c.leaderId = target; await this.putClan(c); await this.news(c.id, 'leader_change', { uid: target, role: 'leader' }); await this.audit(String(actor), 'leader', { clan: c.id, from: actor, to: target, oldRole, ok: true }); return { ok: true as const };
  }
  /** V4.3.167: başkan, bir rolün kritik olmayan yetkilerini açıp kapatır (kişiye özel sınırsız yetki yok). Kilitli yetkiler (rol atama vb.) değiştirilemez. */
  async setRolePerm(actor: number, role: S.Role, perm: S.Perm, on: boolean): Promise<{ ok: true; perms: S.Perm[] } | Err> {
    return this.lock(async () => { const c = await this.clanOf(actor); if (!c || c.leaderId !== actor) return { error: 'forbidden' }; if (!['deputy', 'war', 'finance', 'mod'].includes(role)) return { error: 'bad_role' }; if (!S.GRANTABLE.includes(perm)) return { error: 'bad_perm' };
      const ov = ((c as any).rolePerms ||= {}); const cur = (ov[role] ||= {}); if (S.ROLE_PERMS[role].includes(perm) === on) delete cur[perm]; else cur[perm] = on; if (!Object.keys(cur).length) delete ov[role];
      await this.putClan(c); await this.audit(String(actor), 'rolePerm', { clan: c.id, role, perm, on, ok: true }); return { ok: true as const, perms: S.effPerms(role, undefined, ov[role]) }; });
  }
  /** V4.3.167: finans sorumlusu harcama limiti (işlem başına / günlük); yalnız başkan değiştirir; 0 = limit yok. */
  async setFinLimit(actor: number, perTx: number, daily: number): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const c = await this.clanOf(actor); if (!c || c.leaderId !== actor) return { error: 'forbidden' }; for (const v of [perTx, daily]) if (!Number.isSafeInteger(v) || v < 0 || v > 1_000_000_000) return { error: 'invalid_amount' };
      (c as any).finLimit = { perTx, daily }; await this.putClan(c); await this.audit(String(actor), 'finLimit', { clan: c.id, perTx, daily, ok: true }); return { ok: true as const }; });
  }
  /** Başkan dışındakiler için limit denetimi (sunucuda); kilit içinden çağrılır. Başarıda günlük harcama kaydedilmez — `finLimitUse` ile işlem başarıyla bittikten sonra işlenir. */
  async finLimitCheck(c: Clan, uid: number, amount: number): Promise<Err | null> {
    if (c.leaderId === uid) return null; const L = (c as any).finLimit as { perTx: number; daily: number } | undefined; if (!L) return null;
    if (L.perTx > 0 && amount > L.perTx) return { error: 'spend_limit_tx' }; if (L.daily > 0) { const used = ((await this.store.kvGet(`finuse:${c.id}:${uid}:${S.istDay(this.now())}`)) as number | undefined) || 0; if (used + amount > L.daily) return { error: 'spend_limit_day' }; } return null;
  }
  async finLimitUse(c: Clan, uid: number, amount: number) { if (c.leaderId === uid || !(c as any).finLimit?.daily) return; const k = `finuse:${c.id}:${uid}:${S.istDay(this.now())}`; await this.store.kvPut(k, (((await this.store.kvGet(k)) as number | undefined) || 0) + amount); }
  async roleCounts(c: Clan) { const out: Record<string, { n: number; cap: number | null }> = {}; for (const r of ['leader', 'deputy', 'war', 'finance', 'mod'] as S.Role[]) out[r] = { n: Object.values(c.members).filter((m) => (r === 'mod' ? S.normRole(m.role) === 'mod' : m.role === r)).length, cap: S.ROLE_CAP[r] ?? null }; return out; }
  async setSettings(actor: number, p: Partial<Pick<Clan, 'desc' | 'joinMode' | 'crest' | 'minLevel'>>): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const c = await this.clanOf(actor); if (!c) return { error: 'no_clan' }; if (!this.can(c, actor, 'settings')) return { error: 'forbidden' }; if (p.desc != null) c.desc = String(p.desc).slice(0, 250); if (p.joinMode) c.joinMode = p.joinMode; if (p.crest) { if (c.leaderId !== actor) return { error: 'forbidden' }; c.crest = p.crest; } if (p.minLevel != null) c.minLevel = Math.max(0, p.minLevel | 0); await this.putClan(c); return { ok: true as const }; });
  }

  // ---------------------------------------------------------------- değiştirilemez kasa defteri
  /** Tek giriş noktası. Bakiye + defter aynı işlemde; idempotency anahtarı aynı olayın ikinci yazımını engeller; hash zinciri. */
  private async post(c: Clan, e: { dir: 'in' | 'out'; source: LedgerSource; amount: number; actor: number | null; anon?: boolean; ref: string; key: string; note?: string; reverses?: string }): Promise<LedgerEntry | 'dup' | 'insufficient' | 'invalid'> {
    if (!Number.isSafeInteger(e.amount) || e.amount <= 0) return 'invalid';
    const doc = await this.ledgerDoc(c.id); if (doc.keys[e.key]) return 'dup';
    if (e.dir === 'out' && c.balance < e.amount) return 'insufficient';
    const prev = c.balance; const next = e.dir === 'in' ? prev + e.amount : prev - e.amount; const seq = doc.entries.length + 1; const last = doc.entries[doc.entries.length - 1];
    const ent: LedgerEntry = { id: `K${c.id}-${seq}`, seq, ts: this.now(), dir: e.dir, source: e.source, amount: e.amount, actor: e.actor, anon: !!e.anon, ref: e.ref, prev, next, note: e.note || '', reverses: e.reverses, verified: true, hash: '' };
    ent.hash = sha((last?.hash || '') + JSON.stringify([ent.id, ent.ts, ent.dir, ent.source, ent.amount, ent.actor, ent.ref, ent.prev, ent.next, ent.reverses || '']));
    doc.entries.push(ent); doc.keys[e.key] = ent.id; c.balance = next; await this.store.kvPut(`clanledger:${c.id}`, doc); await this.putClan(c); return ent;
  }
  async verifyLedger(clanId: number): Promise<{ ok: boolean; badAt?: number; balanceOk: boolean }> {
    const c = await this.getClan(clanId); const doc = await this.ledgerDoc(clanId); let prevHash = '', bal = 0;
    for (const e of doc.entries) { const h = sha(prevHash + JSON.stringify([e.id, e.ts, e.dir, e.source, e.amount, e.actor, e.ref, e.prev, e.next, e.reverses || ''])); if (h !== e.hash || e.prev !== bal) return { ok: false, badAt: e.seq, balanceOk: false }; bal = e.dir === 'in' ? bal + e.amount : bal - e.amount; if (bal !== e.next) return { ok: false, badAt: e.seq, balanceOk: false }; prevHash = e.hash; }
    return { ok: true, balanceOk: !!c && c.balance === bal };
  }
  /** Defteri silmek/değiştirmek için API YOKTUR; düzeltme yalnız ters kayıtla. */
  async reverse(clanId: number, entryId: string, actor: string, note: string): Promise<LedgerEntry | Err> {
    return this.lock(async () => {
      const c = await this.getClan(clanId); if (!c) return { error: 'not_found' }; const doc = await this.ledgerDoc(clanId); const orig = doc.entries.find((e) => e.id === entryId); if (!orig) return { error: 'not_found' };
      if (doc.entries.some((e) => e.reverses === entryId)) return { error: 'already_reversed' };
      const r = await this.post(c, { dir: orig.dir === 'in' ? 'out' : 'in', source: 'reversal', amount: orig.amount, actor: null, ref: `reverse:${entryId}`, key: `rev:${entryId}`, note, reverses: entryId });
      if (typeof r === 'string') return { error: r }; await this.audit(actor, 'ledger_reverse', { clanId, entryId, note }); return r;
    });
  }
  /** Üye: özet; yetkili: ayrıntı. Anonimleştirme: ayrıntı yetkisi yoksa aktör gizlenir. */
  async ledgerView(uid: number, q: { filter?: string; search?: string; page?: number; size?: number; period?: string }): Promise<any | Err> {
    const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; const detail = this.can(c, uid, 'viewFinanceDetail'); const aiView = this.seesAi(c, uid); const doc = aiView ? await this.ledgerDoc(c.id) : maskAi(await this.ledgerDoc(c.id));
    const map: Record<string, LedgerCat[]> = { all: [], ad: ['ad'], donation: ['donation'], task: ['task'], war: ['war'], weekly: ['weekly'], ticket: ['ticket'], sponsor: ['sponsor'], tournament: ['tournament', 'prize'], ai: ['ai'], facility: ['facility'], maint: ['maint'], admin: ['admin', 'reversal'] };
    const f = q.filter && q.filter !== 'all' ? q.filter : 'all'; const per = q.period === 'day' || q.period === 'week' || q.period === 'month' ? q.period : 'all';
    /* V4.3.164: gün/hafta/ay sınırları SUNUCUDA, mevcut Europe/Istanbul standardıyla (istDay/weekKey/monthKey) hesaplanır; cihaz saati kullanılmaz. */
    const t = this.now(); const dk = S.istDay(t), wk = S.weekKey(t), mk = S.monthKey(t);
    const inPer = (e: LedgerEntry) => per === 'all' || (per === 'day' ? S.istDay(e.ts) === dk : per === 'week' ? S.weekKey(e.ts) === wk : S.monthKey(e.ts) === mk);
    const byType = (e: LedgerEntry) => (f === 'all' ? true : f === 'expense' ? e.dir === 'out' : (map[f] || []).includes(ledgerCat(e)));
    const sum = (pred: (e: LedgerEntry) => boolean) => { let i = 0, o = 0, n = 0; for (const e of doc.entries) if (pred(e)) { n++; e.dir === 'in' ? (i += e.amount) : (o += e.amount); } return { in: i, out: o, net: i - o, count: n }; };
    const summary = { ...sum((e) => inPer(e) && byType(e)), period: per, filter: f, filtered: f !== 'all' };
    const stats = { day: sum((e) => S.istDay(e.ts) === dk), week: sum((e) => S.weekKey(e.ts) === wk), month: sum((e) => S.monthKey(e.ts) === mk) };
    let rows = doc.entries.filter((e) => inPer(e) && byType(e));
    const nameOf = async (a: number) => (this.names ? await this.names.name(a, c.members[a]?.name) : c.members[a]?.name || `#${a}`);
    const s = (q.search || '').toLowerCase().trim();
    if (s) { const names = new Map<number, string>(); for (const e of rows) if (e.actor && !e.anon && detail && !names.has(e.actor)) names.set(e.actor, String(await nameOf(e.actor)).toLowerCase());
      rows = rows.filter((e) => e.id.toLowerCase().includes(s) || e.note.toLowerCase().includes(s) || e.source.includes(s) || (LEDGER_TR[ledgerCat(e)] || '').toLowerCase().includes(s) || (detail && e.ref.toLowerCase().includes(s)) || (!!e.actor && !e.anon && detail && (names.get(e.actor) || '').includes(s))); }
    const size = Math.min(100, Math.max(1, q.size || 20)); const page = Math.max(1, q.page || 1); const total = rows.length; rows = [...rows].reverse().slice((page - 1) * size, page * size);
    const view = rows.map((e) => ({ id: e.id, ts: e.ts, dir: e.dir, source: e.source, cat: ledgerCat(e), amount: e.amount, prev: e.prev, next: e.next, verified: e.verified, ref: detail ? e.ref : undefined, note: detail ? e.note : '', actor: detail && !e.anon ? e.actor : null, reverses: e.reverses }));
    const nm = new Map<number, { name: string; avatar: string }>(); for (const r of view) { const a = r.actor; if (a && !nm.has(a)) nm.set(a, { name: await nameOf(a), avatar: ((await this.store.kvGet(`avatar:${a}`)) as string | undefined) || '' }); }
    return { balance: c.balance, stats, summary, period: per, filter: f, serverNow: t, rows: view.map((r) => ({ ...r, actorName: r.actor ? nm.get(r.actor)?.name : undefined, actorAvatar: r.actor ? nm.get(r.actor)?.avatar : undefined })), total, page, size, detail, aiView };
  }

  // ---------------------------------------------------------------- gün/hafta durumu ve görevler
  private async roll(c: Clan) {
    const t = this.now(); const dk = S.istDay(t), wk = S.weekKey(t), mk = S.monthKey(t); const cfg = await this.cfg();
    if (c.day.key !== dk) {
      const start = dk * 86_400_000 - S.TZ_OFFSET_MS; // gün başı (UTC ms)
      const claimed: number[] = []; // başka klanda bugün görev kasmış kişiler uygun sayılmaz
      for (const m of Object.values(c.members)) { if (m.joinedAt > start) continue; const used = (await this.store.kvGet(`claimday:${m.userId}`)) as { day: number; clan: number } | undefined; if (used && used.day === dk && used.clan !== c.id) continue; claimed.push(m.userId); }
      c.day = { ...emptyDay(dk), eligible: claimed };
    }
    if (c.week.key !== wk) c.week = { key: wk, wins: 0, winsPaid: false, taskPaid: 0 };
    if (c.ad.month !== mk) c.ad = { ...c.ad, month: mk, committed: 0, reserved: {}, views: c.ad.views };
    for (const [n, r] of Object.entries(c.ad.reserved)) if (r.exp < t) delete c.ad.reserved[n]; // tamamlanmayan reklam: hak tüketilmez, kota geri açılır
    void cfg;
  }
  /** Günlük görevler günlük (1.500) VE haftalık (8.000) sınıra; haftalık/organizasyon görevleri yalnız haftalık sınıra tabidir. Turnuva ödülü/reklam/sponsor/bilet bu sınırın dışındadır. */
  private async taskReward(c: Clan, amount: number, key: string, ref: string, note: string, kind: 'daily' | 'weekly' = 'daily'): Promise<number> {
    const cfg = await this.cfg(); const remDay = kind === 'daily' ? Math.max(0, cfg.tasks.dailyCap - c.day.taskPaid) : Infinity, remWeek = Math.max(0, cfg.tasks.weeklyCap - c.week.taskPaid); const pay = Math.min(amount, remDay, remWeek);
    if (pay <= 0) return 0; const r = await this.post(c, { dir: 'in', source: 'task', amount: pay, actor: null, ref, key, note }); if (typeof r === 'string') return 0; if (kind === 'daily') c.day.taskPaid += pay; c.week.taskPaid += pay; await this.putClan(c); return pay;
  }
  private async markClaim(uid: number, c: Clan) { await this.store.kvPut(`claimday:${uid}`, { day: c.day.key, clan: c.id }); }
  /** Oyuna giriş: gerçek çevrimiçi aktivite. Uygun üyelerin %75'i (yukarı yuvarlı) girince klan kasasına TOPLAM +200, bir kez. */
  async checkin(uid: number): Promise<{ counted: boolean; progress: number; need: number; paid: boolean; reward: number } | Err> {
    return this.lock(async () => {
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; await this.roll(c); const cfg = await this.cfg(); const need = S.loginThreshold(c.day.eligible.length, cfg.tasks.login.frac);
      c.members[uid].lastActive = this.now(); let counted = false;
      if (c.day.eligible.includes(uid) && !c.day.login.includes(uid)) { c.day.login.push(uid); counted = true; await this.markClaim(uid, c); }
      let reward = 0; if (!c.day.loginPaid && need > 0 && c.day.login.length >= need) { c.day.loginPaid = true; reward = await this.taskReward(c, cfg.tasks.login.reward, `login:${c.id}:${c.day.key}`, `login:${c.day.key}`, 'Günlük ortak giriş'); if (reward) await this.news(c.id, 'task_done', { task: 'login', reward }); }
      await this.putClan(c); if (counted) await this.hooks.checkin?.(uid, String(c.day.key)); return { counted, progress: c.day.login.length, need, paid: c.day.loginPaid, reward };
    });
  }
  /** Geçerli sportif galibiyet (sunucuda sonuçlanan maç; matchId bir kez sayılır). */
  async recordWin(uid: number, matchId: string, events = true): Promise<{ counted: boolean } | Err> { return this.lock(() => this.recordWinU(uid, matchId, events)); }
  async recordWinU(uid: number, matchId: string, events = true): Promise<{ counted: boolean } | Err> {
    {
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; await this.roll(c); const cfg = await this.cfg();
      if (c.day.winIds.includes(matchId)) return { counted: false }; c.day.winIds.push(matchId); if (c.day.winIds.length > 300) c.day.winIds.shift();
      await this.markClaim(uid, c); await this.bumpUserWeek(uid, 1); c.day.wins++; c.week.wins++; c.stats.wins++; c.stats.streak = Math.max(1, c.stats.streak + 1);
      if (!c.day.winsPaid && c.day.wins >= cfg.tasks.wins.goal) { c.day.winsPaid = true; await this.taskReward(c, cfg.tasks.wins.reward, `wins:${c.id}:${c.day.key}`, `wins:${c.day.key}`, 'Günlük 10 galibiyet'); }
      if (!c.week.winsPaid && c.week.wins >= cfg.tasks.weeklyWins.goal) { c.week.winsPaid = true; await this.taskReward(c, cfg.tasks.weeklyWins.reward, `wwins:${c.id}:${c.week.key}`, `wwins:${c.week.key}`, 'Haftalık 50 galibiyet', 'weekly'); }
      if (events) S.applyClanEvents(c, `w:${matchId}`, ['win']); await this.putClan(c); await this.hooks.win?.(uid, matchId); return { counted: true };
    }
  }
  /** 16/64 ortak antrenman: buton basışı değil, sunucuda başlayıp GERÇEK süresi dolan antrenman oturumu sayılır (gün başına bir oturum). */
  async practiceStart(uid: number): Promise<{ startedAt: number; endsAt: number; remainingMs: number } | Err> {
    return this.lock(async () => {
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; await this.roll(c); if (!c.day.eligible.includes(uid)) return { error: 'not_eligible' }; if (c.day.practice.includes(uid)) return { error: 'already_done' };
      const t = this.now(), cfg = await this.cfg(); const cur = (await this.store.kvGet(`pracsess:${uid}`)) as { day: number; startedAt: number; endsAt: number } | undefined; if (cur && cur.day === c.day.key) return { ...cur, remainingMs: Math.max(0, cur.endsAt - t) };
      const s = { day: c.day.key, startedAt: t, endsAt: t + cfg.practiceMs }; await this.store.kvPut(`pracsess:${uid}`, s); return { ...s, remainingMs: cfg.practiceMs };
    });
  }
  async practiceFinish(uid: number): Promise<{ progress: number; need: number; paid: boolean } | Err> {
    const c0 = await this.clanOf(uid); if (!c0) return { error: 'no_clan' }; const s = (await this.store.kvGet(`pracsess:${uid}`)) as { day: number; endsAt: number } | undefined; const t = this.now();
    if (!s) return { error: 'not_started' }; if (s.endsAt > t) return { error: 'not_finished', remainingMs: s.endsAt - t } as any;
    const r = await this.practice(uid); await this.store.kvDel(`pracsess:${uid}`); return r;
  }
  async taskHistory(uid: number, limit = 50) {
    const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' } as Err; const doc = await this.ledgerDoc(c.id); const rows = doc.entries.filter((e) => ledgerCat(e) === 'task' && e.dir === 'in').slice(-limit).reverse().map((e: any) => ({ id: e.id, at: e.at, amount: e.amount, note: e.note, ref: e.ref }));
    return { rows, total: rows.reduce((x: number, r: any) => x + r.amount, 0), dailyCap: (await this.cfg()).tasks.dailyCap, weeklyCap: (await this.cfg()).tasks.weeklyCap, paidToday: c.day.taskPaid, paidWeek: c.week.taskPaid };
  }
  async practice(uid: number): Promise<{ progress: number; need: number; paid: boolean } | Err> {
    return this.lock(async () => {
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; await this.roll(c); const cfg = await this.cfg(); const need = S.practiceThreshold(c.day.eligible.length, cfg.tasks.practice.frac);
      if (c.day.eligible.includes(uid) && !c.day.practice.includes(uid)) { c.day.practice.push(uid); await this.markClaim(uid, c); await this.hooks.practice?.(uid, String(c.day.key)); }
      if (!c.day.practicePaid && need > 0 && c.day.practice.length >= need) { c.day.practicePaid = true; await this.taskReward(c, Math.round(cfg.tasks.practice.reward * ((await (this as any).facilityFx?.(c.id))?.practice || 1)), `practice:${c.id}:${c.day.key}`, `practice:${c.day.key}`, 'Ortak antrenman'); }
      await this.putClan(c); return { progress: c.day.practice.length, need, paid: c.day.practicePaid };
    });
  }
  /** Kişi başına bugünkü ve bu haftaki bağış toplamı (sunucu sayacı; gün/hafta değişince kendiliğinden sıfırlanır). */
  async donUse(uid: number) { const t = this.now(), dayKey = S.istDay(t), wkKey = S.weekKey(t); const x = (await this.store.kvGet(`donuse:${uid}`)) as { day: number; wk: number; d: number; w: number } | undefined; return { dayKey, wkKey, day: x && x.day === dayKey ? x.d : 0, week: x && x.wk === wkKey ? x.w : 0 }; }
  /** V4.3.35: meşru oyun gelirinden (maç/bilet/sponsor/satış/ödül/görev…) bağışlanabilir havuz; son eşitlenen bakiyeyle sınırlı. Yönetici/test kaynakları havuza girmez. */
  async donBank(uid: number): Promise<{ legit: number; used: number; avail: number }> { const b = ((await this.store.kvGet(`donbank:${uid}`)) as DonBank | undefined) || { legit: 0, used: 0 }; const sp = await spendableGold(this.store, uid); /* V4.3.125: karantinadaki Altın bağışlanamaz */ const raw = Math.max(0, b.legit - b.used); return { legit: b.legit, used: b.used, avail: Math.max(0, Math.min(raw, sp)) }; }
  /** Bağış: önce meşru gelir havuzundan, kalan kısım kişisel ONLINE hesaptaki KAZANILMIŞ bakiyeden; bağışın kendisi kasaya girer, hedef ödülü sistemden (döngüsel transfer yok). */
  async donate(uid: number, amount: number, reqKey?: string): Promise<{ ok: true; entry: string; replay?: boolean; fromBank?: number } | Err> {
    return this.lock(async () => {
      const cfg = await this.cfg(); const dl = cfg.donate;
      if (!Number.isSafeInteger(amount) || amount < dl.min) return { error: 'invalid_amount' };
      if (amount > dl.max) return { error: 'donate_max' };
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; await this.roll(c); const w = await this.wallet(uid);
      const key = reqKey ? `don:${uid}:${reqKey}` : `don:${uid}:${this.now()}:${randomBytes(4).toString('hex')}`; const prior = (await this.ledgerDoc(c.id)).keys[key]; if (prior) return { ok: true as const, entry: prior, replay: true }; // aynı istek tekrarı: tek bağış
      const du = await this.donUse(uid); if (du.day + amount > dl.daily) return { error: 'donate_daily_limit' }; if (du.week + amount > dl.weekly) return { error: 'donate_weekly_limit' };
      const bank = await this.donBank(uid); const fromBank = Math.min(amount, bank.avail), fromW = amount - fromBank;
      if (w.earned < fromW || w.balance < fromW) return { error: 'insufficient_earned' };
      // tek işlem: önce havuz/cüzdan düş (niyet kaydı), sonra defter; defter reddederse ikisi de geri alınır
      if (fromBank > 0 && !(await debitTrust(this.store, uid, fromBank))) return {error:'insufficient_earned'};
      if (fromBank > 0) { await this.store.kvUpdate<DonBank>(`donbank:${uid}`, (cur) => ({ legit: cur?.legit || 0, used: (cur?.used || 0) + fromBank })); }
      if (fromW > 0) { w.balance -= fromW; w.earned -= fromW; await this.putWallet(uid, w); }
      const r = await this.post(c, { dir: 'in', source: 'donation', amount, actor: uid, ref: `donation:${uid}`, key, note: 'Bağış' }); if (typeof r === 'string') { if (fromBank > 0) { await this.store.kvUpdate<DonBank>(`donbank:${uid}`, (cur) => ({ legit: cur?.legit || 0, used: Math.max(0, (cur?.used || 0) - fromBank) })); await adjustTrust(this.store, uid, fromBank); } if (fromW > 0) { w.balance += fromW; w.earned += fromW; await this.putWallet(uid, w); } return { error: r }; }
      await this.store.kvPut(`donuse:${uid}`, { day: du.dayKey, wk: du.wkKey, d: du.day + amount, w: du.week + amount });
      c.day.donation += amount; if (!c.day.donationPaid && c.day.donation >= cfg.tasks.donation.goal) { c.day.donationPaid = true; await this.taskReward(c, cfg.tasks.donation.reward, `donation_goal:${c.id}:${c.day.key}`, `donation:${c.day.key}`, 'Bağış hedefi'); }
      await this.putClan(c); await this.hooks.donate?.(uid, amount, r.id); if (amount >= 10_000) await this.news(c.id, 'big_donation', { uid, amount, entry: r.id }); return { ok: true as const, entry: r.id, fromBank };
    });
  }
  async tasksView(uid: number): Promise<any | Err> {
    return this.lock(async () => {
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; await this.roll(c); await this.putClan(c); const cfg = await this.cfg(); const t = this.now(); const eligible = c.day.eligible.length;
      const rem = S.adRemaining(c.ad.committed, Object.values(c.ad.reserved).reduce((a, r) => a + r.amount, 0), cfg); const myUsed = ((await this.store.kvGet(`adday:${uid}`)) as { day: number; n: number } | undefined); const used = myUsed && myUsed.day === c.day.key ? myUsed.n : 0;
      const nextMidnight = (c.day.key + 1) * 86_400_000 - S.TZ_OFFSET_MS;
      return {
        day: S.istDayStr(t), resetAt: nextMidnight, eligible, iAmEligible: c.day.eligible.includes(uid),
        login: { progress: c.day.login.length, need: S.loginThreshold(eligible, cfg.tasks.login.frac), reward: cfg.tasks.login.reward, paid: c.day.loginPaid, done: c.day.login.includes(uid) },
        wins: { progress: c.day.wins, need: cfg.tasks.wins.goal, reward: cfg.tasks.wins.reward, paid: c.day.winsPaid },
        practice: { progress: c.day.practice.length, need: S.practiceThreshold(eligible, cfg.tasks.practice.frac), reward: cfg.tasks.practice.reward, paid: c.day.practicePaid, done: c.day.practice.includes(uid) },
        donation: { progress: c.day.donation, need: cfg.tasks.donation.goal, reward: cfg.tasks.donation.reward, paid: c.day.donationPaid },
        weekly: { wins: c.week.wins, need: cfg.tasks.weeklyWins.goal, reward: cfg.tasks.weeklyWins.reward, paid: c.week.winsPaid },
        donate: { ...cfg.donate, ...(await (async () => { const u = await this.donUse(uid); return { usedDay: u.day, usedWeek: u.week, leftDay: Math.max(0, cfg.donate.daily - u.day), leftWeek: Math.max(0, cfg.donate.weekly - u.week) }; })()) },
        caps: { dayPaid: c.day.taskPaid, dayCap: cfg.tasks.dailyCap, weekPaid: c.week.taskPaid, weekCap: cfg.tasks.weeklyCap },
        ad: { mode: cfg.ad.enabled ? 'clan' : 'off', enabled: cfg.ad.enabled, perView: cfg.ad.perView, perAccountPerDay: cfg.ad.perAccountPerDay, myUsedToday: used, canWatch: cfg.ad.enabled ? used < cfg.ad.perAccountPerDay && rem > 0 : false, monthCap: cfg.ad.monthlyCap, monthContributed: c.ad.committed, remaining: rem, lifetimeViews: c.ad.lifetimeViews, lifetimeAmount: c.ad.lifetimeAmount, closed: cfg.ad.enabled && rem <= 0,
          todayContributed: c.ad.byDay[String(c.day.key)] || 0, weekContributed: c.ad.byWeek[String(c.week.key)] || 0, monthViews: c.ad.views[c.ad.month] || 0 },
      };
    });
  }

  // ---------------------------------------------------------------- reklam (SSV tabanlı; istemci callback'i tek başına HİÇBİR ödül vermez)
  async adStart(uid: number): Promise<{ nonce: string; mode: 'clan' | 'personal'; amount: number; remaining: number; expires: number } | Err> {
    return this.lock(async () => {
      const cfg = await this.cfg(); const t = this.now(); const dk = S.istDay(t);
      const used = (await this.store.kvGet(`adday:${uid}`)) as { day: number; n: number; pending?: Record<string, number> } | undefined; const cur: { day: number; n: number; pending: Record<string, number> } = used && used.day === dk ? { day: used.day, n: used.n, pending: used.pending || {} } : { day: dk, n: 0, pending: {} };
      // bekleyen rezervasyonlar da hakkı tutar; süresi dolan serbest kalır
      const pend: Record<string, number> = Object.fromEntries(Object.entries(cur.pending).filter(([, exp]) => exp > t)); cur.pending = pend;
      if (cur.n + Object.keys(pend).length >= cfg.ad.perAccountPerDay) return { error: 'daily_limit' };
      { const dsc = (await this.store.kvGet(`disc:${uid}`)) as { day: number; total: number } | undefined; const dcfg = S.mergeDiscCfg(await this.store.kvGet('disccfg')); if (dsc && dsc.day === dk && dsc.total >= dcfg.totalAdsPerDay) return { error: 'total_limit' }; } // klan reklamı da genel günlük toplamın parçasıdır
      const nonce = randomBytes(16).toString('hex');
      if (!cfg.ad.enabled) { // KAPALI mod: yalnız kişisel, devredilemez ödül; klan kasası etkilenmez
        await this.store.kvPut(`adnonce:${nonce}`, { uid, mode: 'personal', amount: 0, exp: t + cfg.ad.reservationMs, day: dk }); pend[nonce] = t + cfg.ad.reservationMs; await this.store.kvPut(`adday:${uid}`, cur);
        return { nonce, mode: 'personal' as const, amount: 0, remaining: 0, expires: t + cfg.ad.reservationMs };
      }
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; await this.roll(c);
      const reserved = Object.values(c.ad.reserved).reduce((a, r) => a + r.amount, 0); const remaining = S.adRemaining(c.ad.committed, reserved, cfg); const amount = S.adPayout(remaining, cfg); if (amount <= 0) return { error: 'quota_full' };
      c.ad.reserved[nonce] = { amount, uid, exp: t + cfg.ad.reservationMs, day: dk }; pend[nonce] = t + cfg.ad.reservationMs; await this.putClan(c); await this.store.kvPut(`adnonce:${nonce}`, { uid, mode: 'clan', clanId: c.id, amount, exp: t + cfg.ad.reservationMs, day: dk }); await this.store.kvPut(`adday:${uid}`, cur);
      return { nonce, mode: 'clan' as const, amount, remaining: remaining - amount, expires: t + cfg.ad.reservationMs };
    });
  }
  /** SSV doğrulandıktan SONRA çağrılır. Çift callback (transaction_id), yanlış kullanıcı, süresi dolmuş rezervasyon, klan değişimi ve bayrak kapatılması reddedilir. */
  async adCommit(tx: string, uidStr: string, nonce: string, adUnit: string, expectedUnit: string): Promise<{ ok: true; credited: number; mode: string } | Err> {
    return this.lock(async () => {
      if (adUnit !== expectedUnit) return { error: 'bad_ad_unit' };
      if (await this.store.kvGet(`adtx:${tx}`)) return { error: 'duplicate' };
      const r = (await this.store.kvGet(`adnonce:${nonce}`)) as any; if (!r) return { error: 'unknown_nonce' }; if (String(r.uid) !== uidStr) return { error: 'user_mismatch' };
      const t = this.now(); const cfg = await this.cfg(); const uid = Number(uidStr);
      const used: { day: number; n: number; pending: Record<string, number> } = ((await this.store.kvGet(`adday:${uid}`)) as { day: number; n: number; pending: Record<string, number> } | undefined) || { day: r.day, n: 0, pending: {} };
      used.pending = used.pending || {};
      const done = async (x: any) => { await this.store.kvPut(`adtx:${tx}`, { nonce, at: t }); await this.store.kvDel(`adnonce:${nonce}`); return x; };
      if (r.exp < t) { delete used.pending[nonce]; await this.store.kvPut(`adday:${uid}`, used); return done({ error: 'expired' }); }
      if (used.day !== r.day) { used.day = r.day; used.n = 0; used.pending = used.pending || {}; }
      delete used.pending[nonce];
      if (r.mode === 'personal') { used.n++; await this.store.kvPut(`adday:${uid}`, used); const w = await this.wallet(uid); w.cosmetic += 1; await this.putWallet(uid, w); await this.hooks.ad?.(Number(uid), tx); return done({ ok: true as const, credited: 0, mode: 'personal' }); }
      const c = await this.getClan(r.clanId); if (!c) return done({ error: 'no_clan' }); await this.roll(c);
      const res = c.ad.reserved[nonce]; delete c.ad.reserved[nonce];
      if (!cfg.ad.enabled) { await this.putClan(c); return done({ error: 'flag_off' }); }       // bayrak kapatıldıysa ödeme yok
      if (!c.members[uid]) { await this.putClan(c); return done({ error: 'membership_changed' }); } // klan değiştirildi → rezervasyon boşa
      if (!res) { await this.putClan(c); return done({ error: 'reservation_gone' }); }
      const amount = Math.min(res.amount, Math.max(0, cfg.ad.monthlyCap - c.ad.committed)); if (amount <= 0) { await this.putClan(c); return done({ error: 'quota_full' }); }
      const e = await this.post(c, { dir: 'in', source: 'ad', amount, actor: uid, anon: true, ref: `ad:${tx}`, key: `ad:${tx}`, note: 'Günlük Klan Desteği (doğrulanmış izleme)' }); if (typeof e === 'string') return done({ error: e });
      c.ad.committed += amount; c.ad.lifetimeViews++; c.ad.lifetimeAmount += amount; c.ad.views[c.ad.month] = (c.ad.views[c.ad.month] || 0) + 1; c.ad.byDay[String(c.day.key)] = (c.ad.byDay[String(c.day.key)] || 0) + amount; c.ad.byWeek[String(c.week.key)] = (c.ad.byWeek[String(c.week.key)] || 0) + amount;
      (c.ad.byMonth ||= {})[c.ad.month] = (c.ad.byMonth[c.ad.month] || 0) + amount; const ct = (c.ad.contributors ||= []); if (!ct.includes(uid) && ct.length < 500) ct.push(uid); // benzersiz doğrulanmış katkıcı sayısı
      used.n++; await this.store.kvPut(`adday:${uid}`, used); await this.putClan(c); await this.hooks.ad?.(Number(uid), tx); return done({ ok: true as const, credited: amount, mode: 'clan' });
    });
  }

  // ---------------------------------------------------------------- V4.3.167 Klan Bağış Merkezi (reklamla bağış + bakiyeden bağış + geçmiş + haftalık sıralama)
  /** Reklamla bağış kuralları: reklam başı 250 Altın, kullanıcı başına günde 4 reklam (en çok 1.000/gün); ödül doğrudan KLAN KASASINA gider, kişisel bakiye değişmez. Hak kullanıcıya bağlıdır (klan değişimi/çıkış/yeniden kurulum sıfırlamaz); sıfırlanma sunucu günü (İstanbul 00:00). */
  static readonly DON_AD = { reward: 250, perDay: 4, dayCap: 1000, reservationMs: 15 * 60_000 };
  /** V4.3.244: hak ve ödül Reklam Yönetimi'nden değiştirilebilir (varsayılan 250 Altın × 4). */
  async donAdCfg() { const D = ClanService.DON_AD; const k = (await this.store.kvGet('clan:donad')) as { reward?: number; perDay?: number } | undefined; const reward = k?.reward ?? D.reward, perDay = k?.perDay ?? D.perDay; return { ...D, reward, perDay, dayCap: reward * perDay }; }
  crOf?: (uid: number) => Promise<unknown>;
  private async donAdDay(uid: number) { const dk = S.istDay(this.now()); const u = (await this.store.kvGet(`dadday:${uid}`)) as { day: number; n: number; pending: Record<string, number> } | undefined; const cur = u && u.day === dk ? { day: dk, n: u.n, pending: Object.fromEntries(Object.entries(u.pending || {}).filter(([, e]) => e > this.now())) } : { day: dk, n: 0, pending: {} as Record<string, number> }; return cur; }
  async donAdState(uid: number) { const D = await this.donAdCfg(); { const f = await this.donFreeLimit?.(); if (f !== undefined) D.perDay = Math.min(D.perDay, f); } const cur = await this.donAdDay(uid); const left = Math.max(0, D.perDay - cur.n - Object.keys(cur.pending).length); const nextReset = (S.istDay(this.now()) + 1) * 86_400_000 - S.TZ_OFFSET_MS; return { reward: D.reward, perDay: D.perDay, dayCap: D.dayCap, used: cur.n, usedAmount: cur.n * D.reward, pending: Object.keys(cur.pending).length, left, nextReset, serverNow: this.now() }; }
  async donAdStart(uid: number): Promise<{ nonce: string; amount: number; expires: number } | Err> {
    return this.lock(async () => { const D = await this.donAdCfg(); const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; const cur = await this.donAdDay(uid); if (cur.n + Object.keys(cur.pending).length >= D.perDay) return { error: 'daily_limit' };
      const nonce = 'g' + randomBytes(16).toString('hex'); const exp = this.now() + D.reservationMs; cur.pending[nonce] = exp; await this.store.kvPut(`dadnonce:${nonce}`, { uid, clanId: c.id, exp, day: cur.day }); await this.store.kvPut(`dadday:${uid}`, cur); return { nonce, amount: D.reward, expires: exp }; });
  }
  donFreeLimit?: () => Promise<number | undefined>;
  /** V4.3.244 — Ücretsiz mod: reklamla bağışla AYNI günlük sayaç ve miktar; deftere reklam değil "ücretsiz klan desteği" yazılır. */
  async donFree(uid: number, limit: number): Promise<{ ok: true; credited: number } | Err> {
    return this.lock(async () => { const D = await this.donAdCfg(); const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; const cur = await this.donAdDay(uid); if (cur.n + Object.keys(cur.pending).length >= Math.min(D.perDay, limit)) return { error: 'daily_limit' }; await this.roll(c); const ref = `dfree:${uid}:${cur.day}:${cur.n}`;
      const e = await this.post(c, { dir: 'in', source: 'task', amount: D.reward, actor: uid, ref, key: ref, note: 'Ücretsiz günlük klan desteği' }); if (typeof e === 'string') return { error: e }; cur.n++; await this.store.kvPut(`dadday:${uid}`, cur); await this.putClan(c); return { ok: true as const, credited: D.reward }; });
  }
  async donAdCancel(uid: number, nonce: string) { return this.lock(async () => { const r = (await this.store.kvGet(`dadnonce:${nonce}`)) as any; if (!r || r.uid !== uid) return { ok: true as const }; const cur = await this.donAdDay(uid); delete cur.pending[nonce]; await this.store.kvPut(`dadday:${uid}`, cur); await this.store.kvDel(`dadnonce:${nonce}`); return { ok: true as const }; }); }
  async donAdStatus(uid: number, nonce: string) { const r = (await this.store.kvGet(`dadnonce:${nonce}`)) as any; if (r) return r.uid === uid ? { state: 'pending' } : { state: 'unknown' }; const f = (await this.store.kvGet(`dadfin:${nonce}`)) as any; return f && f.uid === uid ? { state: f.ok ? 'done' : 'failed' } : { state: 'unknown' }; }
  /** SSV doğrulandıktan SONRA: çift işlem kimliği, yanlış kullanıcı, süresi dolmuş rezervasyon, klan değişimi, günlük hak aşımı reddedilir; kasa kaydı değiştirilemez deftere tek seferde yazılır. */
  async donAdCommit(tx: string, uidStr: string, nonce: string, adUnit: string, expectedUnit: string): Promise<{ ok: true; credited: number } | Err> {
    return this.lock(async () => { const D = await this.donAdCfg(); if (adUnit !== expectedUnit) return { error: 'bad_ad_unit' }; if (await this.store.kvGet(`dadtx:${tx}`)) return { error: 'duplicate' };
      const r = (await this.store.kvGet(`dadnonce:${nonce}`)) as any; if (!r) return { error: 'unknown_nonce' }; if (String(r.uid) !== uidStr) return { error: 'user_mismatch' }; const uid = Number(uidStr); const t = this.now();
      const fin = async (x: any) => { await this.store.kvPut(`dadtx:${tx}`, { nonce, at: t }); await this.store.kvDel(`dadnonce:${nonce}`); await this.store.kvPut(`dadfin:${nonce}`, { uid, ok: !x.error, at: t }); return x; };
      const cur = await this.donAdDay(uid); delete cur.pending[nonce]; if (r.exp < t) { await this.store.kvPut(`dadday:${uid}`, cur); return fin({ error: 'expired' }); }
      if (r.day !== cur.day) { await this.store.kvPut(`dadday:${uid}`, cur); return fin({ error: 'expired' }); }
      if (cur.n >= D.perDay || (cur.n + 1) * D.reward > D.dayCap) { await this.store.kvPut(`dadday:${uid}`, cur); return fin({ error: 'daily_limit' }); }
      const c = await this.clanOf(uid); if (!c || c.id !== r.clanId || !c.members[uid]) { await this.store.kvPut(`dadday:${uid}`, cur); return fin({ error: 'membership_changed' }); } await this.roll(c);
      const e = await this.post(c, { dir: 'in', source: 'ad', amount: D.reward, actor: uid, ref: `dad:${tx}`, key: `dad:${tx}`, note: 'Reklamla bağış (doğrulanmış izleme)' }); if (typeof e === 'string') { await this.store.kvPut(`dadday:${uid}`, cur); return fin({ error: e }); }
      cur.n++; await this.store.kvPut(`dadday:${uid}`, cur); await this.putClan(c); return fin({ ok: true as const, credited: D.reward }); });
  }
  /** Bağış Merkezi görünümü: kasa, kendi bağış özeti (günlük/haftalık/toplam; reklam ve bakiye ayrı), son bağışlar, haftalık üye sıralaması. Tümü defterden türetilir. */
  async donCenter(uid: number): Promise<any | Err> {
    const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; const doc = await this.ledgerDoc(c.id); const t = this.now(); const dk = S.istDay(t), wk = S.weekKey(t);
    const isAd = (e: LedgerEntry) => e.source === 'ad' && String(e.ref || '').startsWith('dad:'); const isBal = (e: LedgerEntry) => e.source === 'donation' && e.dir === 'in'; const isFree = (e: LedgerEntry) => String(e.ref || '').startsWith('dfree:');
    const rows = doc.entries.filter((e) => (isAd(e) || isBal(e) || isFree(e)) && e.actor); const kind = (e: LedgerEntry) => (isAd(e) ? 'ad' : isFree(e) ? 'free' : 'balance');
    const acc = () => ({ ad: 0, balance: 0, total: 0 }); const mine = { day: acc(), week: acc(), all: acc() }; const rank = new Map<number, { ad: number; balance: number }>();
    for (const e of rows) { const k = kind(e) as 'ad' | 'balance'; const a = e.actor as number; if (a === uid) { for (const [b, on] of [[mine.day, S.istDay(e.ts) === dk], [mine.week, S.weekKey(e.ts) === wk], [mine.all, true]] as const) if (on) { b[k] += e.amount; b.total += e.amount; } }
      if (S.weekKey(e.ts) === wk) { const r = rank.get(a) || { ad: 0, balance: 0 }; r[k] += e.amount; rank.set(a, r); } }
    const nm = async (u: number) => (this.names ? await this.names.name(u, c.members[u]?.name) : c.members[u]?.name || `#${u}`);
    const ranking = await Promise.all([...rank.entries()].map(([u, r]) => ({ u, ...r, total: r.ad + r.balance })).sort((a, b) => b.total - a.total).slice(0, 20).map(async (r, i) => ({ rank: i + 1, userId: r.u, name: String(await nm(r.u)), ad: r.ad, balance: r.balance, total: r.total, me: r.u === uid })));
    const recent = await Promise.all(rows.filter((e) => e.actor === uid).slice(-40).reverse().map(async (e) => ({ id: e.id, ts: e.ts, amount: e.amount, kind: kind(e) })));
    const clubName = String(await nm(uid)); const donate = (await this.cfg()).donate;
    return { balance: c.balance, serverNow: t, club: { name: clubName, crest: this.crOf ? await this.crOf(uid) : null }, clanCrest: c.crest, ad: await this.donAdState(uid), mine, recent, ranking, weekKey: wk, limits: { min: donate.min, max: donate.max, daily: donate.daily, weekly: donate.weekly } };
  }
  /** 18/64 finans merkezi: kategori ve zaman serileri defterin TAMAMINDAN hesaplanır (kesme yok); zincir doğrulaması ile birlikte. */
  async financeSummary(uid: number): Promise<any | Err> {
    const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; const doc = await this.ledgerDoc(c.id); const cat: Record<string, { in: number; out: number; n: number }> = {}; const det: Record<string, { in: number; out: number; n: number }> = {}; const day: Record<string, { in: number; out: number }> = {}; const month: Record<string, { in: number; out: number }> = {};
    for (const e of doc.entries) { const k = e.source; const b = (cat[k] ||= { in: 0, out: 0, n: 0 }); b[e.dir === 'in' ? 'in' : 'out'] += e.amount; b.n++; { const x = (det[ledgerCat(e)] ||= { in: 0, out: 0, n: 0 }); x[e.dir === 'in' ? 'in' : 'out'] += e.amount; x.n++; } for (const [m, key] of [[day, S.istDayStr(e.ts)], [month, S.monthKey(e.ts)]] as const) { const r = (m[key] ||= { in: 0, out: 0 }); r[e.dir === 'in' ? 'in' : 'out'] += e.amount; } }
    const arr = (m: Record<string, { in: number; out: number }>, n: number) => Object.entries(m).sort(([x], [y]) => (x < y ? -1 : 1)).slice(-n).map(([key, v]) => ({ key, ...v, net: v.in - v.out }));
    const v = await this.verifyLedger(c.id); const totIn = doc.entries.reduce((x, e) => x + (e.dir === 'in' ? e.amount : 0), 0), totOut = doc.entries.reduce((x, e) => x + (e.dir === 'out' ? e.amount : 0), 0);
    return { balance: c.balance, entries: doc.entries.length, totalIn: totIn, totalOut: totOut, categories: Object.entries(cat).map(([source, x]) => ({ source, ...x })).sort((x, y) => y.in + y.out - (x.in + x.out)), cats: Object.entries(det).map(([key, x]) => ({ cat: key, ...x })).sort((x, y) => y.in + y.out - (x.in + x.out)), daily: arr(day, 30), monthly: arr(month, 12), chain: v };
  }
  /** Tam dışa aktarım (CSV): yetkili rol; kayıt sayısı sınırı yok. */
  async ledgerCsv(uid: number): Promise<string | Err> {
    const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.can(c, uid, 'viewFinanceDetail')) return { error: 'forbidden' }; const doc = this.seesAi(c, uid) ? await this.ledgerDoc(c.id) : maskAi(await this.ledgerDoc(c.id)); const q = (s: string) => `"${String(s).replace(/"/g, '""')}"`;
    return ['id,ts,dir,source,amount,prev,next,note,category'].concat(doc.entries.map((e) => [e.id, new Date(e.ts).toISOString(), e.dir, e.source, e.amount, e.prev, e.next, q(e.note), q(LEDGER_TR[ledgerCat(e)] || ledgerCat(e))].join(','))).join('\n');
  }
  /** 17/64 destek geçmişi + grafikler: günlük/haftalık/aylık seri defterden türetilir (grafik = defter), ömür boyu gerçek izlenme ve benzersiz katkıcı sayısı. */
  async adHistory(uid: number): Promise<any | Err> {
    const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; const doc = await this.ledgerDoc(c.id); const ads = doc.entries.filter((e: any) => e.source === 'ad' && e.dir === 'in');
    const bucket = (f: (t: number) => string | number) => { const m: Record<string, { amount: number; views: number }> = {}; for (const e of ads as any[]) { const k = String(f(e.ts)); const b = (m[k] ||= { amount: 0, views: 0 }); b.amount += e.amount; b.views++; } return Object.entries(m).map(([k, v]) => ({ key: k, ...v })).sort((x, y) => (x.key < y.key ? -1 : 1)); };
    const cfg = await this.cfg();
    return { enabled: cfg.ad.enabled, perView: cfg.ad.perView, perAccountPerDay: cfg.ad.perAccountPerDay, monthlyCap: cfg.ad.monthlyCap, daily: bucket((t) => S.istDayStr(t)).slice(-30), weekly: bucket((t) => S.weekKey(t)).slice(-12), monthly: bucket((t) => S.monthKey(t)).slice(-12),
      lifetime: { views: ads.length, amount: (ads as any[]).reduce((x, e) => x + e.amount, 0), contributors: (c.ad.contributors || []).length }, recent: (ads as any[]).slice(-30).reverse().map((e) => ({ id: e.id, at: e.ts, amount: e.amount })) };
  }
  // ---------------------------------------------------------------- harcama ve oylama
  async spend(uid: number, amount: number, note: string): Promise<{ ok: true; entry?: string; proposal?: string } | Err> {
    return this.lock(async () => {
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.can(c, uid, 'spend')) return { error: 'forbidden' }; if (!Number.isSafeInteger(amount) || amount <= 0) return { error: 'invalid_amount' }; { const lim = await this.finLimitCheck(c, uid, amount); if (lim) return lim; }
      const reserve = Math.floor(c.balance * 0.1); if (c.balance - amount < reserve) return { error: 'reserve_floor' };
      if (amount > Math.max(100_000, Math.floor(c.balance * 0.3))) { const ts = this.now(); const p: Proposal = { id: `P${c.id}-${ts}`, kind: 'spend', amount, note: note.slice(0, 80), by: uid, ends: ts + 48 * 3600_000, yes: [uid], no: [], status: 'open', eligible: Object.keys(c.members).map(Number) }; c.proposals.push(p); await this.putClan(c); return { ok: true as const, proposal: p.id }; }
      const r = await this.post(c, { dir: 'out', source: 'expense', amount, actor: uid, ref: `spend:${note.slice(0, 20)}`, key: `sp:${c.id}:${this.now()}:${randomBytes(3).toString('hex')}`, note: note.slice(0, 80) }); if (typeof r === 'string') return { error: r }; return { ok: true as const, entry: r.id };
    });
  }
  async vote(uid: number, pid: string, yes: boolean): Promise<{ status: Proposal['status'] } | Err> {
    return this.lock(async () => {
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; const p = c.proposals.find((x) => x.id === pid); if (!p) return { error: 'not_found' }; await this.settleProposal(c, p);
      if (p.status !== 'open') return { status: p.status }; if (!p.eligible.includes(uid)) return { error: 'not_eligible' }; if (p.yes.includes(uid) || p.no.includes(uid)) return { error: 'already_voted' };
      (yes ? p.yes : p.no).push(uid); await this.settleProposal(c, p); await this.putClan(c); return { status: p.status };
    });
  }
  private async settleProposal(c: Clan, p: Proposal) {
    if (p.status !== 'open') return; const t = this.now(); const n = p.eligible.length; const voted = p.yes.length + p.no.length;
    if (p.yes.length > n / 2) p.status = 'passed'; else if (p.no.length >= n / 2) p.status = 'rejected'; else if (t > p.ends) p.status = voted >= n / 2 && p.yes.length > p.no.length ? 'passed' : 'expired';
    if (p.status === 'passed' && p.payload?.fac && this.facilityHook) { p.status = (await this.facilityHook(c, p)) ? 'executed' : 'rejected'; return; }
    if (p.status === 'passed' && p.payload?.stad && this.stadiumHook) { p.status = (await this.stadiumHook(c, p)) ? 'executed' : 'rejected'; return; }
    if (p.status === 'passed') { const r = await this.post(c, { dir: 'out', source: 'expense', amount: p.amount, actor: p.by, ref: `proposal:${p.id}`, key: `prop:${p.id}`, note: p.note }); p.status = typeof r === 'string' ? 'rejected' : 'executed'; }
  }

  // ---------------------------------------------------------------- turnuvalar
  async createTournament(t: { kind: S.TournamentKind; name?: string; teamSize: 5 | 10 | 20; season: string; opensAt: number; locksAt: number }, actor: string) {
    return this.lock(async () => { const id = `T${((await this.store.kvGet('tournext')) as number | undefined) || 1}`; await this.store.kvPut('tournext', Number(id.slice(1)) + 1); const cfg = await this.cfg();
      const tour = { id, kind: t.kind, name: t.name || S.TOURNAMENT_NAMES[t.kind], teamSize: t.teamSize, season: t.season, fee: S.tournamentFee(t.kind, cfg.fees), opensAt: t.opensAt, locksAt: t.locksAt, seasonEndsAt: t.opensAt + S.SEASON_DAYS * 86_400_000, status: 'open' as 'open' | 'locked' | 'done', regs: {} as Record<string, any>, rulesPublished: S.KNOCKOUT_RULES }; // ücret ilan anında dondurulur (geriye dönük değişmez)
      await this.store.kvPut(`tour:${id}`, tour); await this.audit(actor, 'tournament_create', tour); return tour; });
  }
  async addQual(clanId: number, kind: string) { await this.store.kvUpdate(`qual:${clanId}`, (cur: string[] | undefined) => [...new Set([...(cur || []), kind])]); }
  async putTour(t: any) { await this.store.kvPut(`tour:${t.id}`, t); }
  async tournament(id: string): Promise<any> { return this.store.kvGet(`tour:${id}`); }
  async listTournaments(): Promise<any[]> { return (await this.store.kvList('tour:')).map((x) => x.value); }
  private elig?: (clanId: number, tour: any) => Promise<S.Qualification>;
  /** Sportif yeterlilik sağlayıcısı (klan savaş ligi + geçmiş sezon hakkı). Ücret kesilmeden ÖNCE denetlenir. */
  setEligibility(fn: (clanId: number, tour: any) => Promise<S.Qualification>) { this.elig = fn; }
  async eligibility(uid: number, tid: string): Promise<any | Err> { const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; const tour = await this.tournament(tid); if (!tour) return { error: 'not_found' }; return this.elig ? this.elig(c.id, tour) : { ok: true, needTier: 0, tier: 0, viaSeason: false }; }
  async register(uid: number, tid: string, members: number[]): Promise<{ ok: true; fee: number; reward: number } | Err> {
    return this.lock(async () => {
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.can(c, uid, 'tournament')) return { error: 'forbidden' };
      const tour = await this.tournament(tid); if (!tour) return { error: 'not_found' }; const t = this.now(); if (tour.status !== 'open' || t < tour.opensAt || t > tour.locksAt) return { error: 'closed' }; if (tour.regs[c.id]) return { error: 'already_registered' };
      const set = [...new Set(members)]; if (set.length !== tour.teamSize || !set.every((m) => c.members[m])) return { error: 'bad_roster' };
      if (this.elig) { const q = await this.elig(c.id, tour); if (!q.ok) return { error: 'not_qualified', need: q.needTier, tier: q.tier } as any; }
      await this.roll(c); const r = await this.post(c, { dir: 'out', source: 'tournament', amount: tour.fee, actor: uid, ref: `reg:${tid}`, key: `fee:${tid}:${c.id}`, note: `${tour.name} katılım ücreti` }); if (r === 'insufficient') return { error: 'insufficient_funds' }; if (typeof r === 'string' && tour.fee > 0) return { error: r };
      tour.regs[c.id] = { clanId: c.id, roster: set, paid: tour.fee, refunded: false, played: {}, assigned: {} }; await this.store.kvPut(`tour:${tid}`, tour);
      const cfg = await this.cfg(); let reward = 0; if (set.length >= cfg.tasks.official.members) reward = await this.taskReward(c, cfg.tasks.official.reward, `official:${tid}:${c.id}`, `official:${tid}`, 'Resmi turnuva katılımı', 'weekly'); await this.news(c.id, 'tournament_reg', { tid, name: tour.name });
      return { ok: true as const, fee: tour.fee, reward };
    });
  }
  /** İptalde tam iade, yalnız bir kez; kilitten sonra iade yok. */
  async cancelRegistration(uid: number, tid: string): Promise<{ ok: true; refunded: number } | Err> {
    return this.lock(async () => {
      const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.can(c, uid, 'tournament')) return { error: 'forbidden' }; const tour = await this.tournament(tid); const reg = tour?.regs?.[c.id]; if (!reg) return { error: 'not_registered' };
      if (reg.refunded) return { error: 'already_refunded' }; if (tour.status !== 'open' || this.now() > tour.locksAt) return { error: 'locked' };
      let amt = 0; if (reg.paid > 0) { const r = await this.post(c, { dir: 'in', source: 'refund', amount: reg.paid, actor: uid, ref: `refund:${tid}`, key: `refund:${tid}:${c.id}`, note: 'Turnuva iptal iadesi' }); if (typeof r === 'string' && r !== 'dup') return { error: r }; amt = reg.paid; }
      reg.refunded = true; delete tour.regs[c.id]; await this.store.kvPut(`tour:${tid}`, tour); return { ok: true as const, refunded: amt };
    });
  }
  async lockTournament(tid: string, actor: string) { return this.lock(async () => { const tour = await this.tournament(tid); if (!tour) return { error: 'not_found' } as Err; tour.status = 'locked'; for (const r of Object.values<any>(tour.regs)) { for (const m of r.roster) { r.assigned[m] = r.assigned[m] ?? 1; r.played[m] = r.played[m] ?? 0; } } await this.store.kvPut(`tour:${tid}`, tour); await this.audit(actor, 'tournament_lock', { tid }); return { ok: true as const }; }); }
  async reportPlayed(tid: string, clanId: number, userId: number, played: number, assigned: number) { return this.lock(async () => { const tour = await this.tournament(tid); const r = tour?.regs?.[clanId]; if (!r || !r.roster.includes(userId) || tour.status === 'done') return { error: 'invalid' } as Err; r.played[userId] = played; r.assigned[userId] = assigned; await this.store.kvPut(`tour:${tid}`, tour); return { ok: true as const }; }); }
  /** Sunucu ödülü TEK KEZ dağıtır: %90 hak kazananların kişisel ONLINE hesabına eşit, %10 klan kasasına; efekt ve elmas. */
  async settle(tid: string, results: { clanId: number; rank: number }[], actor: string): Promise<{ ok: true; paid: any[] } | Err> { return this.lock(() => this.settleU(tid, results, actor)); }
  async settleU(tid: string, results: { clanId: number; rank: number }[], actor: string): Promise<{ ok: true; paid: any[] } | Err> {
    {
      const tour = await this.tournament(tid); if (!tour) return { error: 'not_found' }; if (tour.status === 'done') return { error: 'already_settled' }; if (tour.status === 'open') return { error: 'not_locked' };
      const paid: any[] = []; const t = this.now();
      for (const res of results) {
        const reg = tour.regs[res.clanId]; const c = await this.getClan(res.clanId); if (!reg || !c) continue;
        const lockedList: S.Participant[] = reg.roster.map((u: number) => ({ userId: u, played: reg.played[u] || 0, assigned: reg.assigned[u] || 0 })); const st = S.settlePrize(tour.kind, res.rank, lockedList);
        for (const p of st.payouts) {
          // 13/64: ödül geçmişi + kalıcı koleksiyon — cüzdandan bağımsız, kendi idempotency anahtarıyla (yarım kalan dağıtım yeniden çalışınca eksik kalmaz)
          if (await this.store.kvPutIfAbsent(`evt:prizehist:${tid}:${p.userId}`, { at: t })) {
            const rec: S.PrizeRecord = { tid, name: tour.name, kind: tour.kind, rank: res.rank, clanId: c.id, amount: p.amount, diamonds: p.diamonds, at: t };
            await this.store.kvUpdate(`prizehist:${p.userId}`, (cur: S.PrizeRecord[] | undefined) => [rec, ...(cur || [])].slice(0, 200));
            await this.store.kvUpdate(`coll:${p.userId}`, (cur: S.CollectionItem[] | undefined) => { const have = new Set((cur || []).map((x) => x.id)); return [...(cur || []), ...S.collectionFor(tour.kind, res.rank, tid, t).filter((x) => !have.has(x.id))]; });
          }
          const w = (await this.store.kvGet(`wallet:${p.userId}`)) || { balance: 0, earned: 0, diamonds: 0, cosmetic: 0 }; const seen: Record<string, 1> = (await this.store.kvGet(`wkeys:${p.userId}`)) || {}; const k = `prize:${tid}`; if (seen[k]) continue; w.balance += p.amount; w.earned += p.amount; w.diamonds += p.diamonds; seen[k] = 1; await this.store.kvPut(`wkeys:${p.userId}`, seen); await this.putWallet(p.userId, w);
          const eff = ((await this.store.kvGet(`effects:${p.userId}`)) as S.Effect[] | undefined) || []; const kind = S.effectForRank(res.rank); await this.store.kvPut(`effects:${p.userId}`, S.supersedeEffects(eff, tour.kind, { kind, tournament: tour.kind, rank: res.rank, from: t })); }
        if (res.rank === 1 && (await this.store.kvPutIfAbsent(`evt:trophy:${tid}:${c.id}`, { at: t }))) await this.store.kvUpdate(`trophies:${c.id}`, (n: number | undefined) => (n || 0) + 1); // klan kupa sayısı (global sıralama kaynağı)
        if (st.clanShare > 0) await this.post(c, { dir: 'in', source: 'prize', amount: st.clanShare, actor: null, ref: `prize:${tid}`, key: `prize:${tid}:${c.id}`, note: `${tour.name} #${res.rank} ödül payı` });
        const evs: S.ClanEv[] = tour.kind === 'champions' ? ['champions'] : tour.kind === 'europe' ? ['europe'] : tour.kind === 'continents' ? ['continents'] : tour.kind === 'world' ? ['world'] : []; if (res.rank === 1 && evs.length) S.applyClanEvents(c, `title:${tid}`, evs);
        c.effects = S.supersedeEffects(c.effects, tour.kind, { kind: S.effectForRank(res.rank), tournament: tour.kind, rank: res.rank, from: t }); await this.putClan(c);
        await this.news(c.id, 'tournament_result', { tid, rank: res.rank, perPerson: st.perPerson }); await this.events?.emit({ id: `reward:${tid}:${c.id}`, kind: 'reward', clanId: c.id, data: { name: tour.name, rank: res.rank, uids: Object.keys(c.members).map(Number) } }); paid.push({ clanId: c.id, rank: res.rank, ...st });
      }
      tour.results = paid.map((x) => ({ clanId: x.clanId, rank: x.rank, memberShare: x.playersPool, clanShare: x.clanShare, perPerson: x.perPerson, paidMembers: x.payouts.length, ineligible: x.ineligible.length })); tour.status = 'done'; await this.store.kvPut(`tour:${tid}`, tour); await this.audit(actor, 'tournament_settle', { tid, results }); return { ok: true as const, paid };
    }
  }
  async prizeHistory(uid: number) { const c = await this.clanOf(uid); return { mine: ((await this.store.kvGet(`prizehist:${uid}`)) as S.PrizeRecord[] | undefined) || [], collection: ((await this.store.kvGet(`coll:${uid}`)) as S.CollectionItem[] | undefined) || [], clan: c ? await this.clanPrizes(c.id) : [] }; }
  private async clanPrizes(clanId: number) { const out: any[] = []; for (const t of await this.listTournaments()) for (const r of (t.results as any[] | undefined) || []) if (r.clanId === clanId) out.push({ tid: t.id, name: t.name, kind: t.kind, ...r }); return out; }
  async userEffect(uid: number, lowDevice = false) { const list = (((await this.store.kvGet(`effects:${uid}`)) as S.Effect[] | undefined) || []).filter((e) => !this.weekOf || !String(e.tournament || '').startsWith('weekly-')); /* haftalık derece efekti artık canlı sıralamadan gelir (rankFx); burada yalnız turnuva efektleri */ return S.activeEffect(list, { inClan: !!(await this.clanIdOf(uid)), lowDevice, now: this.now() }); }


  // ---------------------------------------------------------------- zamanlanmış işler (jobs.ts)
  async driftAll() { return this.lock(async () => { for (const c of await this.listClans()) { c.motivation = S.motivationDrift(c.motivation); await this.putClan(c); } }); }
  async autoLock(now: number) { return this.lock(async () => { for (const tr of await this.listTournaments()) if (tr.status === 'open' && now > tr.locksAt) { tr.status = 'locked'; for (const r of Object.values<any>(tr.regs)) for (const m of r.roster) { r.assigned[m] = r.assigned[m] ?? 1; r.played[m] = r.played[m] ?? 0; } await this.store.kvPut(`tour:${tr.id}`, tr); await this.audit('scheduler', 'tournament_lock', { tid: tr.id }); } }); }
  async expireProposals() { return this.lock(async () => { for (const c of await this.listClans()) { let ch = false; for (const p of c.proposals) if (p.status === 'open') { await this.settleProposal(c, p); if (p.status !== 'open') ch = true; } if (ch) await this.putClan(c); } }); }

  // ---------------------------------------------------------------- haber + sohbet
  async news(clanId: number, type: string, data: any) { const key = `clannews:${clanId}`; const list: any[] = (await this.store.kvGet(key)) || []; list.push({ id: list.length + 1, ts: this.now(), type, data }); if (list.length > 300) list.shift(); await this.store.kvPut(key, list);
    const sys: Record<string, string> = { war_result: 'Klan savaşı sonuçlandı.', tournament_result: 'Turnuva sonuçlandı.', league_promotion: 'Klan bir üst lige yükseldi!', league_relegation: 'Klan bir alt lige düştü.', member_join: 'Yeni bir üye klana katıldı.' }; if (sys[type]) await this.systemChat(clanId, sys[type]); } // 30/64: olay → sistem mesajı (ayrıntısız)
  /** V4.3.164: haber akışı (yalnız OLAYLAR; kullanıcı duyuruları ayrı depoda). Üye/bağış olaylarında kulüp adı OKUMA ANINDA güncel addan çözülür; sunucu zamanı döner. */
  async newsList(uid: number): Promise<any> {
    const id = await this.clanIdOf(uid); if (!id) return { error: 'no_clan' }; const c = await this.getClan(id); const raw: any[] = (await this.store.kvGet(`clannews:${id}`)) || [];
    const items = [...raw].filter((x) => x.type !== 'announcement' && (x.type !== 'ai_rules' || (!!c && this.seesAi(c, uid)))).reverse().slice(0, 100); const nm = async (u?: number) => (u ? (this.names ? await this.names.name(u, c?.members[u]?.name) : c?.members[u]?.name) || null : null);
    const out: any[] = []; for (const x of items) { const d = { ...(x.data || {}) }; if (typeof d.uid === 'number') d.memberName = await nm(d.uid); if (x.type === 'member_join' && !d.memberName) d.memberName = d.name || null; out.push({ id: x.id, type: x.type, ts: x.ts, data: d, role: typeof d.uid === 'number' ? c?.members[d.uid]?.role || null : null }); }
    return out;
  }
  // ---------------------------------------------------------------- V4.3.164 klan duyuruları (haber akışından AYRI)
  private annKey(id: number) { return `clanann:${id}`; }
  private async annList(id: number): Promise<any[]> { const own: any[] = (await this.store.kvGet(this.annKey(id))) || []; const legacy: any[] = ((await this.store.kvGet(`clannews:${id}`)) || []).filter((x: any) => x.type === 'announcement').map((x: any) => ({ id: `n${x.id}`, title: '', text: String(x.data?.text || ''), name: x.data?.by || '', role: null, ts: x.ts, pinned: false, legacy: true }));
    return [...own, ...legacy]; }
  async annView(uid: number): Promise<any | Err> {
    const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; const list = await this.annList(c.id); list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.ts - a.ts);
    return { items: list.slice(0, 50).map((a) => ({ id: a.id, title: a.title, text: a.text, by: a.uid || null, name: a.name, role: a.role, ts: a.ts, editedAt: a.editedAt || null, pinned: !!a.pinned, legacy: !!a.legacy })), canManage: this.can(c, uid, 'announce'), serverNow: this.now() };
  }
  private annClean(title: string, text: string): { title: string; text: string } | 'empty' | string {
    const t = String(title || '').trim().slice(0, 60), b = String(text || '').trim().slice(0, 400); if (!b) return 'empty'; const sc = screenMsg(`${t} ${b}`.trim()); if (!sc.ok) return sc.error || 'invalid';
    if (/reklam|ad[ _]?view|satın|satin|purchase|bağış tutar|\bTL\b/i.test(`${t} ${b}`)) return 'private_detail'; return { title: t, text: b };
  }
  async annPost(uid: number, title: string, text: string): Promise<{ ok: true; id: string } | Err> {
    return this.lock(async () => { const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.can(c, uid, 'announce')) return { error: 'forbidden' }; const k = this.annClean(title, text); if (typeof k === 'string') return { error: k };
      const list: any[] = (await this.store.kvGet(this.annKey(c.id))) || []; const last = list[list.length - 1]; if (last && last.uid === uid && this.now() - last.ts < 3000) return { error: 'rate_limit' }; const seq = (((await this.store.kvGet(`clanann:seq:${c.id}`)) as number | undefined) || 0) + 1; await this.store.kvPut(`clanann:seq:${c.id}`, seq);
      const name = this.names ? await this.names.name(uid, c.members[uid].name) : c.members[uid].name; const id = `a${seq}`; list.push({ id, title: k.title, text: k.text, uid, name, role: c.members[uid].role, ts: this.now(), pinned: false }); while (list.length > 100) { const i = list.findIndex((x) => !x.pinned); list.splice(i < 0 ? 0 : i, 1); } await this.store.kvPut(this.annKey(c.id), list);
      await this.systemChat(c.id, `Duyuru: ${(k.title || k.text).slice(0, 120)}`); return { ok: true as const, id }; });
  }
  async annEdit(uid: number, id: string, title: string, text: string): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.can(c, uid, 'announce')) return { error: 'forbidden' }; const k = this.annClean(title, text); if (typeof k === 'string') return { error: k };
      const list: any[] = (await this.store.kvGet(this.annKey(c.id))) || []; const a = list.find((x) => x.id === id); if (!a) return { error: 'not_found' }; a.title = k.title; a.text = k.text; a.editedAt = this.now(); await this.store.kvPut(this.annKey(c.id), list); await this.audit(String(uid), 'clan_ann_edit', { clanId: c.id, id }); return { ok: true as const }; });
  }
  async annDelete(uid: number, id: string): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.can(c, uid, 'announce')) return { error: 'forbidden' };
      const list: any[] = (await this.store.kvGet(this.annKey(c.id))) || []; const i = list.findIndex((x) => x.id === id); if (i < 0) return { error: 'not_found' }; const [gone] = list.splice(i, 1); await this.store.kvPut(this.annKey(c.id), list); await this.audit(String(uid), 'clan_ann_delete', { clanId: c.id, id, by: gone.uid }); return { ok: true as const }; });
  }
  async annPin(uid: number, id: string, pinned: boolean): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.can(c, uid, 'announce')) return { error: 'forbidden' };
      const list: any[] = (await this.store.kvGet(this.annKey(c.id))) || []; const a = list.find((x) => x.id === id); if (!a) return { error: 'not_found' }; if (pinned) for (const x of list) x.pinned = false; a.pinned = !!pinned; await this.store.kvPut(this.annKey(c.id), list); return { ok: true as const }; });
  }
  /** 30/64: sistem sohbet mesajı (olay haberi). Özel reklam/satın alma/bağış tutarı gibi ayrıntılar KABUL EDİLMEZ (kara liste). */
  async systemChat(clanId: number, text: string) { if (/reklam|ad[ _]?view|satın|satin|purchase|bağış tutar|tutar|TL\b/i.test(text)) return false; const key = `clanchat:${clanId}`; const list: any[] = (await this.store.kvGet(key)) || []; list.push({ id: list.length + 1, ts: this.now(), uid: 0, name: 'Sistem', body: text.slice(0, 200), system: true }); if (list.length > 300) list.shift(); await this.store.kvPut(key, list); return true; }
  /** Klan duyurusu: yalnız 'announce' yetkisi (başkan/yardımcı); haber akışına ve sistem sohbetine yazılır; kısa ve ayrıntısız metin. */
  /** Lider kısaltmayı değiştirir (mevcut klanlar için güvenli geçiş: kısaltma kuralı ihlal ediyorsa tagPending işaretlidir). Üyelik kısaltmayı kullanıcı adına KAYDETMEZ; gösterim klandan türetilir. */
  async setTag(uid: number, raw: string): Promise<{ ok: true; tag: string } | Err> {
    return this.lock(async () => { const c = await this.clanOf(uid); if (!c) return { error: 'no_clan' }; if (c.members[uid]?.role !== 'leader') return { error: 'forbidden' }; const tag = normTag(raw); const tc = tagCheck(tag); if (tc !== 'ok') return { error: tc === 'invalid' ? 'invalid' : 'tag_' + tc };
      if ((await this.listClans()).some((o) => o.id !== c.id && tagSkeleton(o.tag) === tagSkeleton(tag))) return { error: 'tag_taken' }; const last = (c as any).tagAt as number | undefined; if (last && this.now() - last < 7 * 24 * 3600_000 && !(c as any).tagPending) return { error: 'tag_cooldown' };
      c.tag = tag; (c as any).tagAt = this.now(); delete (c as any).tagPending; await this.putClan(c); return { ok: true as const, tag }; });
  }
  /** Açılışta/yönetimde çağrılır: kuralı ihlal eden ya da çakışan mevcut etiketleri değiştirmeden "seçim bekliyor" işaretler (veri kaybı yok). */
  async tagMigration(): Promise<number> {
    return this.lock(async () => { const all = (await this.listClans()).sort((a, b) => a.createdAt - b.createdAt || a.id - b.id); const seen = new Set<string>(); let n = 0; for (const c of all) { const sk = tagSkeleton(c.tag); const bad = tagCheck(c.tag) !== 'ok' && !/^[A-Z0-9]{2,4}$/.test(c.tag); const dup = seen.has(sk); if ((bad || dup) && !(c as any).tagPending) { (c as any).tagPending = true; await this.putClan(c); n++; } else if (!dup) seen.add(sk); } return n; });
  }
  async announce(uid: number, text: string): Promise<{ ok: true } | Err> { const r = await this.annPost(uid, '', text); return 'error' in r ? r : { ok: true as const }; }
  async chatPost(uid: number, uname0: string, body: string): Promise<{ ok: true } | Err> {
    const uname = this.names ? await this.names.name(uid, uname0) : uname0;
    return this.lock(async () => { const id = await this.clanIdOf(uid); if (!id) return { error: 'no_clan' }; const sc = screenMsg(body); if (!sc.ok) return { error: sc.error }; const b = sc.text; const key = `clanchat:${id}`; const list: any[] = (await this.store.kvGet(key)) || []; const blocked: number[] = (await this.store.kvGet(`blocks:${uid}`)) || []; void blocked;
      if ((((await this.store.kvGet(`soc:mute:${uid}`)) as number | undefined) || 0) > this.now()) return { error: 'muted' }; const last = list.filter((m) => m.uid === uid).pop(); if (last && this.now() - last.ts < 1000) return { error: 'rate_limit' }; const seqk = `clanchat:seq:${id}`; const mseq = (((await this.store.kvGet(seqk)) as number | undefined) || 0) + 1; await this.store.kvPut(seqk, mseq); const mid = `clan${id}-${mseq}`; const ts0 = this.now(); list.push({ id: list.length + 1, mid, ts: ts0, uid, name: uname, body: b, system: false }); await this.store.kvPut(`chatarc:${mid}`, { mid, channel: `clan:${id}`, uid, name: uname, body: b, ts: ts0 }); /* değiştirilemez kanıt kaydı: mesaj silinse/düzenlense de kalır */ if (list.length > 300) list.shift(); await this.store.kvPut(key, list); return { ok: true as const }; });
  }
  async chatList(uid: number): Promise<any[] | Err> { const id = await this.clanIdOf(uid); if (!id) return { error: 'no_clan' }; const blocked: number[] = (await this.store.kvGet(`blocks:${uid}`)) || []; return ((await this.store.kvGet(`clanchat:${id}`)) || []).filter((m: any) => !blocked.includes(m.uid) && !m.hidden).slice(-60); }
  async block(uid: number, target: number) { const k = `blocks:${uid}`; const l: number[] = (await this.store.kvGet(k)) || []; if (!l.includes(target)) l.push(target); await this.store.kvPut(k, l); return { ok: true as const }; }
  async report(uid: number, target: number, reason: string) { return this.lock(async () => { const l: any[] = (await this.store.kvGet('reports')) || []; l.push({ id: l.length + 1, ts: this.now(), by: uid, target, reason: String(reason).slice(0, 200), status: 'open' }); await this.store.kvPut('reports', l); return { ok: true as const }; }); }
  async reports() { return ((await this.store.kvGet('reports')) as any[]) || []; }
  /** Hesap silme / mahremiyet: üyelik ve kişisel veriler silinir; kasa defteri kayıtları aktörü anonimleştirilerek kalır. */
  // ── V4.3.25: kullanıcının klan geçmişi (katıldığı/ayrıldığı klanlar; ayrılınca silinmez) ──
  private async hrecs(uid: number): Promise<any[]> { return ((await this.store.kvGet(`clanhist:${uid}`)) as any[]) || []; }
  private async histOpen(c: Clan, uid: number, at: number) { const l = await this.hrecs(uid); if (l.some((r) => r.clanId === c.id && !r.leftAt)) return; l.push({ clanId: c.id, name: c.name, tag: c.tag, crest: c.crest, role: c.members[uid]?.role || 'member', joinedAt: at, winsAt: c.stats?.wins || 0, pts: 0 }); await this.store.kvPut(`clanhist:${uid}`, l.slice(-60)); }
  private async histClose(c: Clan, uid: number, reason: string) { const l = await this.hrecs(uid); const r = [...l].reverse().find((x) => x.clanId === c.id && !x.leftAt); if (!r) return; r.leftAt = this.now(); r.reason = reason; r.role = c.members[uid]?.role || r.role; r.clanWins = Math.max(0, (c.stats?.wins || 0) - (r.winsAt || 0)); await this.store.kvPut(`clanhist:${uid}`, l); }
  /** Kullanıcının klan geçmişi: katılma/ayrılma tarihi, görev, savaş katkısı (kişisel galibiyet puanı + üyelikte klanın kazandığı savaşlar). */
  async myHistory(uid: number): Promise<{ list: any[]; current: number }> {
    const c = await this.clanOf(uid); if (c && c.members[uid]) await this.histOpen(c, uid, c.members[uid].joinedAt || this.now()); const l = await this.hrecs(uid);
    const out = [...l].reverse().map((r) => { const cur = !r.leftAt && c && c.id === r.clanId; return { clanId: r.clanId, name: cur ? c!.name : r.name, tag: cur ? c!.tag : r.tag, crest: cur ? c!.crest : r.crest, role: cur ? c!.members[uid]?.role || r.role : r.role, joinedAt: r.joinedAt, leftAt: r.leftAt || 0, reason: r.reason || '', pts: r.pts || 0, clanWins: cur ? Math.max(0, (c!.stats?.wins || 0) - (r.winsAt || 0)) : r.clanWins || 0, current: !!cur }; });
    return { list: out, current: c ? c.id : 0 };
  }
  /** V4.3.125 Aşama 6: hesap silme klan tarafı — lider ise liderlik otomatik devredilir (silmeyi ENGELLEMEZ); tek üyeyse klan kaldırılır; başvuru/bekleyen kayıtlar temizlenir. */
  async deleteAccountData(uid: number) { return this.lock(async () => { const c = await this.clanOf(uid); let info: { clanId?: number; newLeader?: number; disbanded?: boolean } = {};
    if (c) { const rest = Object.keys(c.members).map(Number).filter((m) => m !== uid && m > 0); info.clanId = c.id;
      if (c.leaderId === uid) { if (rest.length) { rest.sort((a, b) => (S.ROLE_RANK[c.members[b].role as S.Role] - S.ROLE_RANK[c.members[a].role as S.Role]) || ((c.members[a] as any).joinedAt - (c.members[b] as any).joinedAt)); const nl = rest[0]; c.members[nl].role = 'leader'; c.leaderId = nl; info.newLeader = nl; } else info.disbanded = true; }
      delete c.members[uid]; c.applications = (c.applications || []).filter((a: any) => a.userId !== uid);
      if (info.disbanded) { await this.store.kvDel(`clan:${c.id}`); } else await this.putClan(c); }
    for (const k of [`userclan:${uid}`, `wallet:${uid}`, `effects:${uid}`, `blocks:${uid}`, `adday:${uid}`, `claimday:${uid}`, `wkeys:${uid}`, `clanhist:${uid}`, `donbank:${uid}`, `donuse:${uid}`, `userweek:${uid}`, `contrib:${uid}`, `contrib:hist:${uid}`, `clancd:u:${uid}`, `clanunlock:${uid}`, `clancard:${uid}`, `appl:${uid}`, `appmine:${uid}`, `leftat:${uid}`, `cjump:${uid}`]) await this.store.kvDel(k); return { ok: true as const, ...info }; }); }
}
function emptyDay(key: number): DayState { return { key, eligible: [], login: [], loginPaid: false, wins: 0, winsPaid: false, practice: [], practicePaid: false, donation: 0, donationPaid: false, winIds: [], taskPaid: 0 }; }
function deepMerge(a: any, b: any): any { if (b && typeof b === 'object' && !Array.isArray(b)) { const r = { ...(a && typeof a === 'object' ? a : {}) }; for (const k of Object.keys(b)) r[k] = deepMerge(r[k], b[k]); return r; } return b; }
export { ok };
function Clan_REBRAND() { return { nameCost: 2_000_000, crestCost: 1_000_000, cooldownMs: 7 * 24 * 3600 * 1000 }; }
