// 62/64 + Aşama 88 Hata & Öneri sistemi (mevcut destek/şikâyet altyapısının parçası; ikinci bir sistem DEĞİL).
// Hata bildirimi / öneri: kategori + başlık + açıklama + ekran + adımlar + sürüm + isteğe bağlı ekran görüntüsü. Hassas veri sızdırmaz:
// metin sunucuda yeniden ayıklanır (redact), kayıtta jeton/e-posta/kayıt dosyası YOKTUR; ekran görüntüsü yalnız açık onayla, boyut/tür sınırlı ve yalnız yönetici ayrıntısında.
// Başvuru durumu ve ÖDÜL durumu ayrı kaydedilir (status / rw). Ödül yalnız doğrulanmış başvuruya, bir kez, bütçe içinde, yetkili hesapla verilir.
// Ödül oyun bakiyesine istemci tarafında İKİ AŞAMALI eklenir: sunucu "verildi" kaydı tutar, istemci uygular + onaylar (ack); çift ödeme/kayıp olmaz.
import { linkScan } from './autoMod';
import { createHash } from 'node:crypto';
import { redact } from '../../shared/src/redact';
import type { Store } from './store';

export const CATS = ['bug', 'feature', 'other'] as const; export type FCat = (typeof CATS)[number];
export const STATUSES = ['new', 'triaged', 'need_info', 'verified', 'planned', 'dev', 'resolved', 'rejected', 'duplicate'] as const; export type FStatus = (typeof STATUSES)[number];
/** Ödüle uygun (doğrulanmış) durumlar. */
export const REWARDABLE: FStatus[] = ['verified', 'planned', 'dev', 'resolved'];
export const BUG_SUBS = ['gameplay', 'match', 'economy', 'ui', 'account', 'performance', 'security', 'other'] as const;
export const IDEA_SUBS = ['gameplay', 'economy', 'ui', 'social', 'other'] as const;
export const SEVS = ['small', 'major', 'big', 'critical'] as const; export type Sev = (typeof SEVS)[number];
export const KINDS = ['bug_small', 'bug_major', 'bug_big', 'bug_critical', 'idea', 'idea_major', 'idea_week'] as const; export type RKind = (typeof KINDS)[number];
export const STATUS_TR: Record<FStatus, string> = { new: 'Bekliyor', triaged: 'İnceleniyor', need_info: 'Ek bilgi bekleniyor', verified: 'Doğrulandı', planned: 'Planlandı', dev: 'Geliştiriliyor', resolved: 'Çözüldü', rejected: 'Reddedildi', duplicate: 'Tekrarlanan bildirim' };
export const LIMITS = { textMin: 10, textMax: 1000, perDay: 5, shotMaxBytes: 190_000, replyMax: 500, dupMs: 10 * 60_000, titleMin: 3, titleMax: 80, stepsMax: 600, benefitMax: 600, screenMax: 60, msgMax: 500, msgPerDay: 20, msgsPerItem: 60, reasonMax: 200 };
export interface FbCfg { version: number; manualClaim: boolean; bugOn: boolean; ideaOn: boolean; rewardOn: boolean; showCaps: boolean; amounts: Record<RKind, number>; dailyLimit: number; weeklyLimit: number; dailyBudget: number; weeklyBudget: number; grantMaxGold: number; grantMaxDia: number }
export const FB_DEFAULTS: FbCfg = { version: 1, manualClaim: true, bugOn: true, ideaOn: true, rewardOn: true, showCaps: true, amounts: { bug_small: 5000, bug_major: 15000, bug_big: 40000, bug_critical: 75000, idea: 10000, idea_major: 25000, idea_week: 50000 }, dailyLimit: LIMITS.perDay, weeklyLimit: 20, dailyBudget: 500_000, weeklyBudget: 2_000_000, grantMaxGold: 200_000, grantMaxDia: 500 };
export interface FMsg { at: number; from: 'user' | 'staff'; by?: string; text: string }
export interface Rw { state: 'granted' | 'claimed' | 'cancelled'; kind: RKind; gold: number; dia: number; reason: string; by: string; at: number; claimedAt?: number; applied?: true; cancelledAt?: number; cancelBy?: string; cancelReason?: string }
export interface Lock { at: number; by: string; reason: string; reopenedAt?: number; reopenBy?: string }
export interface Item {
  id: string; uid: number; cat: FCat; text: string; ver: string; platform: string; code: string | null; hasShot: boolean; shot?: string; status: FStatus; reply?: string; createdAt: number; updatedAt: number; hist: { at: number; status: FStatus; by: string }[]; sum: string;
  title?: string; sub?: string; screen?: string; steps?: string; benefit?: string; video?: string; sec?: true; sev?: Sev; dupOf?: string; msgs?: FMsg[]; rw?: Rw; su?: true; uw?: true; sid?: string; lock?: Lock; notes?: { at: number; by: string; text: string }[];
}
export type Err = { error: 'link_not_allowed' | 'invalid' | 'rate_limited' | 'weekly_limit' | 'duplicate' | 'unknown' | 'consent_required' | 'shot_invalid' | 'shot_too_large' | 'disabled' | 'reward_off' | 'confirm_required' | 'reason_required' | 'not_verified' | 'already_rewarded' | 'duplicate_flag' | 'budget_exceeded' | 'week_taken' | 'kind_mismatch' | 'over_limit' | 'rewarded' | 'msg_limit' | 'too_many_msgs' | 'locked' | 'note_invalid' | 'not_claimable' | 'already_claimed' | 'cancelled' | 'not_locked' | 'not_pending' };
export interface Hooks { notify?: (uid: number, key: string, tpl: 'fbUpdate' | 'fbReward', text: string) => Promise<void> | void; audit?: (e: any) => void; who?: (uid: number) => Promise<{ id: number; username: string; club?: string } | undefined> }
const day = (t: number) => new Date(t).toISOString().slice(0, 10);
/** Hafta anahtarı: Pazartesi başlangıçlı (UTC) tarih. */
export const weekKey = (t: number) => { const d = new Date(t); const dow = (d.getUTCDay() + 6) % 7; return day(t - dow * 86_400_000); };
const SHOT = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 600);
const str = (v: unknown, max: number) => (typeof v === 'string' ? redact(v.trim()).slice(0, max) : '');
const safeVideo = (v: unknown) => { try { const u = new URL(String(v)); return u.protocol === 'https:' && !u.username && !u.password && !u.port && String(v).length <= 200 ? u.toString() : null; } catch { return null; } };
const rwView = (r?: Rw) => (r ? { state: r.state, kind: r.kind, gold: r.gold, dia: r.dia, at: r.at, claimed: r.state === 'claimed', cancelled: r.state === 'cancelled', pending: r.state === 'granted' } : null);
/** Okunabilir kısa başvuru ID'si (HT-1042 / ON-1047). Değişmez sistem ID'si (FB…) korunur; yeni kayıtlarda sid kayıtlıdır, eskilerde kimlikten türetilir. */
export const shortId = (i: { id: string; cat: string; sid?: string }) => i.sid || `${i.cat === 'bug' ? 'HT' : 'ON'}-${(parseInt(i.id.slice(2, 8), 36) % 9000) + 1000}`;
export const view = (i: Item, withShot = false) => ({ id: i.id, cat: i.cat, text: i.text, ver: i.ver, platform: i.platform, code: i.code, hasShot: i.hasShot, status: i.status, reply: i.reply ?? null, createdAt: i.createdAt, updatedAt: i.updatedAt, ...(withShot && i.shot ? { shot: i.shot } : {}), ...(i.title ? { title: i.title } : {}), ...(i.sub ? { sub: i.sub } : {}), unread: !!i.su, reward: rwView(i.rw), sid: shortId(i), locked: !!i.lock && !i.lock.reopenedAt });

export class FeedbackService {
  constructor(private store: Store, private now: () => number = Date.now, private hooks: Hooks = {}) {}
  // ---------- ayarlar
  async cfg(): Promise<FbCfg> { const c = ((await this.store.kvGet('fb:cfg')) as Partial<FbCfg>) || {}; return { ...FB_DEFAULTS, ...c, amounts: { ...FB_DEFAULTS.amounts, ...(c.amounts || {}) } }; }
  /** Oyuncunun gördüğü ayarlar: ödül üst sınırları admin tutarlarından türetilir (tutar değişince otomatik güncellenir). */
  async publicCfg() {
    const c = await this.cfg(); const a = c.amounts; const show = c.rewardOn && c.showCaps;
    return { manualClaim: c.manualClaim !== false, bugOn: c.bugOn, ideaOn: c.ideaOn, rewardOn: c.rewardOn, dailyLimit: c.dailyLimit, weeklyLimit: c.weeklyLimit, caps: show ? { bug: Math.max(a.bug_small, a.bug_major, a.bug_big, a.bug_critical), idea: Math.max(a.idea, a.idea_major, a.idea_week), amounts: a } : null, bugSubs: BUG_SUBS, ideaSubs: IDEA_SUBS };
  }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: FbCfg } | { ok: false; err: string }> {
    if (!p?.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const b = await this.cfg(); const n: FbCfg = JSON.parse(JSON.stringify(b)); const int = (v: any, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
    for (const k of ['bugOn', 'ideaOn', 'rewardOn', 'showCaps', 'manualClaim'] as const) if (p[k] !== undefined) { if (typeof p[k] !== 'boolean') return { ok: false, err: `invalid:${k}` }; n[k] = p[k]; }
    for (const k of KINDS) if (p.amounts?.[k] !== undefined) { if (!int(p.amounts[k], 0, 10_000_000)) return { ok: false, err: `invalid:amounts.${k}` }; n.amounts[k] = p.amounts[k]; }
    const lims: [keyof FbCfg, number, number][] = [['dailyLimit', 1, 50], ['weeklyLimit', 1, 200], ['dailyBudget', 0, 1e9], ['weeklyBudget', 0, 1e9], ['grantMaxGold', 0, 1e8], ['grantMaxDia', 0, 100_000]];
    for (const [k, lo, hi] of lims) if (p[k] !== undefined) { if (!int(p[k], lo, hi)) return { ok: false, err: `invalid:${k}` }; (n as any)[k] = p[k]; }
    n.version = b.version + 1; await this.store.kvPut('fb:cfg', n); this.hooks.audit?.({ method: 'GAME', path: 'feedback.cfg', admin: by, before: b, after: n, reason: String(p.reason).slice(0, 200), status: 200 }); return { ok: true, cfg: n };
  }
  // ---------- gönderim
  async submit(uid: number, b: any): Promise<{ ok: true; id: string; status: FStatus } | Err> {
    const cat = b?.cat, text = typeof b?.text === 'string' ? b.text.trim() : ''; if (!CATS.includes(cat) || text.length < LIMITS.textMin || text.length > LIMITS.textMax) return { error: 'invalid' };
    for (const k of ['title', 'text', 'steps', 'benefit', 'screen'] as const) if (typeof b?.[k] === 'string' && linkScan(b[k].replace(/\S+@\S+/g, ' '))) return { error: 'link_not_allowed' }; // bağlantı yalnız 'video' alanında serbest
    const ver = typeof b?.ver === 'string' && /^[0-9A-Za-z._+-]{1,24}$/.test(b.ver) ? b.ver : null; const platform = ['android', 'ios', 'web'].includes(b?.platform) ? b.platform : null; const code = b?.code == null || b.code === '' ? null : (/^[A-Za-z0-9_.-]{1,40}$/.test(String(b.code)) ? String(b.code) : 'INVALID'); if (!ver || !platform) return { error: 'invalid' };
    const c = await this.cfg(); if ((cat === 'bug' && !c.bugOn) || (cat === 'feature' && !c.ideaOn)) return { error: 'disabled' };
    let title: string | undefined; if (b?.title != null && b.title !== '') { title = str(b.title, LIMITS.titleMax); if (title.length < LIMITS.titleMin) return { error: 'invalid' }; }
    const subs: readonly string[] = cat === 'bug' ? BUG_SUBS : cat === 'feature' ? IDEA_SUBS : ['other']; const sub = typeof b?.sub === 'string' && subs.includes(b.sub) ? b.sub : undefined;
    let video: string | undefined; if (b?.video != null && b.video !== '') { const v = safeVideo(b.video); if (!v) return { error: 'invalid' }; video = v; }
    let shot: string | undefined; if (b?.shot != null && b.shot !== '') { if (b.consent !== true) return { error: 'consent_required' }; const m = SHOT.exec(String(b.shot)); if (!m) return { error: 'shot_invalid' }; if (Math.floor(m[2].length * 0.75) > LIMITS.shotMaxBytes) return { error: 'shot_too_large' }; shot = String(b.shot); }
    const t = this.now(); const clean = redact(text); const sum = createHash('sha256').update(`${uid}|${cat}|${clean}`).digest('hex').slice(0, 24);
    const all = (await this.store.kvList(`fb:item:`)).map((x) => x.value as Item);
    const rk = `fb:rate:${uid}:${day(t)}`; const used = ((await this.store.kvGet(rk)) as number | undefined) ?? 0; if (used >= c.dailyLimit) return { error: 'rate_limited' };
    const weekAgo = t - 7 * 86_400_000; if (all.filter((v) => v.uid === uid && v.createdAt > weekAgo).length >= c.weeklyLimit) return { error: 'weekly_limit' };
    for (const v of all) if (v.uid === uid && v.sum === sum && t - v.createdAt < LIMITS.dupMs) return { error: 'duplicate' };
    await this.store.kvPut(rk, used + 1); const id = `FB${t.toString(36)}${sum.slice(0, 6)}`;
    const steps = str(b?.steps, LIMITS.stepsMax), benefit = str(b?.benefit, LIMITS.benefitMax), screen = str(b?.screen, LIMITS.screenMax);
    const seq = (await this.store.kvUpdate<number>('fb:sid:' + cat, (cur) => (cur ?? 1000 + (cat === 'bug' ? 41 : 46)) + 1)) as number; const it: Item = { sid: `${cat === 'bug' ? 'HT' : 'ON'}-${seq}`, id, uid, cat, text: clean, ver, platform, code, hasShot: !!shot, ...(shot ? { shot } : {}), status: 'new', createdAt: t, updatedAt: t, hist: [{ at: t, status: 'new', by: 'user' }], sum,
      ...(title ? { title } : {}), ...(sub ? { sub } : {}), ...(screen ? { screen } : {}), ...(steps ? { steps } : {}), ...(benefit ? { benefit } : {}), ...(video ? { video } : {}), ...(cat === 'bug' && sub === 'security' ? { sec: true as const } : {}) };
    // Kopya denetimi: aynı (normalize) metin başka bir kullanıcıdan daha önce geldiyse işaretlenir (ödül engeli; yönetici kararı).
    const ck = `fb:cp:${createHash('sha256').update(`${cat}|${norm(`${title || ''} ${clean}`)}`).digest('hex').slice(0, 32)}`; if (!(await this.store.kvPutIfAbsent(ck, { id, uid }))) { const o = (await this.store.kvGet(ck)) as { id: string; uid: number } | undefined; if (o && o.uid !== uid) it.dupOf = o.id; }
    await this.store.kvPut(`fb:item:${id}`, it); return { ok: true, id, status: 'new' };
  }
  // ---------- oyuncu görünümü
  private async mineItems(uid: number) { return (await this.store.kvList('fb:item:')).map((x) => x.value as Item).filter((i) => i.uid === uid).sort((a, b) => b.createdAt - a.createdAt); }
  async mine(uid: number) { return (await this.mineItems(uid)).map((i) => view(i)); }
  /** Oyuncu için tek başvuru: mesajlar ve durum geçmişi (personel adı gizli). */
  async mineOne(uid: number, id: string) { const i = (await this.store.kvGet(`fb:item:${id}`)) as Item | undefined; if (!i || i.uid !== uid) return null; return { ...view(i), steps: i.steps ?? null, screen: i.screen ?? null, benefit: i.benefit ?? null, video: i.video ?? null, hist: i.hist.map((h) => ({ at: h.at, status: h.status })), msgs: (i.msgs || []).map((m) => ({ at: m.at, from: m.from, text: m.text })), rewardReason: i.rw?.reason ?? null }; }
  async summary(uid: number) { const l = await this.mineItems(uid); const r = l.filter((i) => i.rw && i.rw.state !== 'cancelled'); return { total: l.length, rewarded: r.filter((i) => i.rw!.state === 'claimed').length, gold: r.filter((i) => i.rw!.state === 'claimed').reduce((a, i) => a + i.rw!.gold, 0), diamonds: r.filter((i) => i.rw!.state === 'claimed').reduce((a, i) => a + i.rw!.dia, 0), unread: l.filter((i) => i.su).length, unclaimed: r.filter((i) => i.rw!.state === 'granted').length }; }
  async rewards(uid: number) { const r = (await this.mineItems(uid)).filter((i) => i.rw).map((i) => ({ id: i.id, sid: shortId(i), title: i.title || (i.cat === 'bug' ? 'Hata bildirimi' : 'Öneri'), cat: i.cat, kind: i.rw!.kind, gold: i.rw!.gold, dia: i.rw!.dia, at: i.rw!.at, claimedAt: i.rw!.claimedAt ?? null, state: i.rw!.state, claimed: i.rw!.state === 'claimed', cancelled: i.rw!.state === 'cancelled', applied: !!i.rw!.applied, reason: i.rw!.reason })); return { pending: r.filter((x) => x.state === 'granted'), toApply: r.filter((x) => x.state === 'claimed' && !x.applied), history: r.filter((x) => x.state !== 'granted'), all: r }; }
  /** Manuel ödül alma: tek atomik sunucu işlemi. Yalnız 'granted' → 'claimed' geçişi bir kez başarılı olur (çift tıklama / ikinci cihaz 'already_claimed'). Bakiye istemcide uygulanır; kaybolmaması için 'applied' ack'ine kadar toApply'da kalır. */
  async claim(uid: number, id: string): Promise<{ ok: true; reward: { id: string; gold: number; dia: number; title: string; cat: string } } | Err> {
    let res: 'unknown' | 'ok' | 'claimed' | 'cancelled' | 'none' = 'unknown'; let out: any; const t = this.now();
    await this.store.kvUpdate<Item>(`fb:item:${id}`, (cur) => { if (!cur || cur.uid !== uid) return undefined; if (!cur.rw) { res = 'none'; return undefined; } if (cur.rw.state === 'claimed') { res = 'claimed'; return undefined; } if (cur.rw.state === 'cancelled') { res = 'cancelled'; return undefined; } cur.rw = { ...cur.rw, state: 'claimed', claimedAt: t }; cur.updatedAt = t; res = 'ok'; out = { id: cur.id, gold: cur.rw.gold, dia: cur.rw.dia, title: cur.title || (cur.cat === 'bug' ? 'Hata bildirimi' : 'Öneri'), cat: cur.cat }; return cur; });
    if (res === 'unknown') return { error: 'unknown' }; if (res === 'none') return { error: 'not_claimable' }; if (res === 'claimed') return { error: 'already_claimed' }; if (res === 'cancelled') return { error: 'cancelled' };
    await this.store.kvPut(`fb:rwlog:${t.toString(36)}:c:${id}`, { id, uid, kind: 'claim', gold: out.gold, dia: out.dia, reason: 'oyuncu aldı', by: 'user', at: t });
    return { ok: true, reward: out };
  }
  /** Yetkili ödül iptali (yalnız henüz alınmamış): bütçe rezervi iade edilir; ayrı yetki + denetim kaydı. */
  async cancelReward(id: string, reason: unknown, by: string): Promise<{ ok: true } | Err> {
    const why = str(reason, LIMITS.reasonMax); if (why.length < 3) return { error: 'reason_required' }; let res: 'unknown' | 'ok' | 'state' = 'unknown'; let uid = 0; let gold = 0; let at = 0; const t = this.now();
    await this.store.kvUpdate<Item>(`fb:item:${id}`, (cur) => { if (!cur) return undefined; if (!cur.rw || cur.rw.state !== 'granted') { res = 'state'; return undefined; } uid = cur.uid; gold = cur.rw.gold; at = cur.rw.at; cur.rw = { ...cur.rw, state: 'cancelled', cancelledAt: t, cancelBy: by.slice(0, 40), cancelReason: why }; cur.su = true; cur.updatedAt = t; res = 'ok'; return cur; });
    if (res === 'unknown') return { error: 'unknown' }; if (res === 'state') return { error: 'not_pending' }; if (gold > 0) await this.release(gold, at);
    this.hooks.audit?.({ method: 'GAME', path: 'feedback.reward.cancel', admin: by, target: String(uid), after: { id, gold }, reason: why, status: 200 }); await this.tell(uid, `fbrc:${id}`, 'fbUpdate', 'Ödül kaydın yetkili tarafından iptal edildi.'); return { ok: true };
  }
  /** Kilitle ve kapat: kapanış gerekçesi zorunlu; yeni mesaj/dosya engellenir, eski yazışma okunur; hazır (alınmamış) ödül iptal EDİLMEZ. */
  async close(id: string, reason: unknown, by: string): Promise<{ ok: true } | Err> {
    const why = str(reason, LIMITS.reasonMax); if (why.length < 3) return { error: 'reason_required' }; let res: 'unknown' | 'ok' | 'locked' = 'unknown'; let uid = 0; let title = ''; const t = this.now();
    await this.store.kvUpdate<Item>(`fb:item:${id}`, (cur) => { if (!cur) return undefined; if (cur.lock && !cur.lock.reopenedAt) { res = 'locked'; return undefined; } uid = cur.uid; title = cur.title || ''; cur.lock = { at: t, by: by.slice(0, 40), reason: why }; cur.su = true; cur.updatedAt = t; cur.hist.push({ at: t, status: cur.status, by: by.slice(0, 40) }); res = 'ok'; return cur; });
    if (res === 'unknown') return { error: 'unknown' }; if (res === 'locked') return { error: 'locked' };
    this.hooks.audit?.({ method: 'GAME', path: 'feedback.close', admin: by, target: String(uid), after: { id }, reason: why, status: 200 }); /* V4.3.13: kilitleme/kapatma oyuncuya bildirim göndermez */ return { ok: true };
  }
  async reopen(id: string, reason: unknown, by: string): Promise<{ ok: true } | Err> {
    const why = str(reason, LIMITS.reasonMax); if (why.length < 3) return { error: 'reason_required' }; let res: 'unknown' | 'ok' | 'free' = 'unknown'; let uid = 0; const t = this.now();
    await this.store.kvUpdate<Item>(`fb:item:${id}`, (cur) => { if (!cur) return undefined; if (!cur.lock || cur.lock.reopenedAt) { res = 'free'; return undefined; } uid = cur.uid; cur.lock = { ...cur.lock, reopenedAt: t, reopenBy: by.slice(0, 40) }; cur.updatedAt = t; res = 'ok'; return cur; });
    if (res === 'unknown') return { error: 'unknown' }; if (res === 'free') return { error: 'not_locked' };
    this.hooks.audit?.({ method: 'GAME', path: 'feedback.reopen', admin: by, target: String(uid), after: { id }, reason: why, status: 200 }); return { ok: true };
  }
  /** İstemci ödülü yerel bakiyeye ekledikten sonra onaylar; yalnız kendi 'granted' kayıtları 'claimed' olur (tekrar çağrı zararsız). */
  async ack(uid: number, ids: unknown): Promise<{ ok: true; acked: number }> {
    let n = 0; for (const id of (Array.isArray(ids) ? ids : []).slice(0, 50)) { if (typeof id !== 'string') continue; let did = false; await this.store.kvUpdate<Item>(`fb:item:${id}`, (cur) => { if (!cur || cur.uid !== uid || !cur.rw || cur.rw.state === 'cancelled' || cur.rw.applied) return undefined; /* eski (v88) otomatik eklenmiş ödül: 'granted' + ack → Alındı */ cur.rw = { ...cur.rw, state: 'claimed', claimedAt: cur.rw.claimedAt ?? this.now(), applied: true }; did = true; return cur; }); if (did) n++; }
    return { ok: true, acked: n };
  }
  async remove(uid: number, id: string): Promise<{ ok: true } | Err> { const it = (await this.store.kvGet(`fb:item:${id}`)) as Item | undefined; if (!it || it.uid !== uid) return { error: 'unknown' }; if (it.rw) return { error: 'rewarded' }; await this.store.kvDel(`fb:item:${id}`); return { ok: true }; }
  async markRead(uid: number, id: string) { await this.store.kvUpdate<Item>(`fb:item:${id}`, (cur) => { if (!cur || cur.uid !== uid || !cur.su) return undefined; delete cur.su; return cur; }); return { ok: true as const, unread: (await this.mineItems(uid)).filter((i) => i.su).length }; }
  /** Başvuru üzerinden karşılıklı mesajlaşma: oyuncu tarafı. */
  async post(uid: number, id: string, body: any): Promise<{ ok: true } | Err> {
    if (typeof body?.text === 'string' && linkScan(body.text.replace(/\S+@\S+/g, ' '))) return { error: 'link_not_allowed' };
    const text = str(body?.text, LIMITS.msgMax); if (text.length < 2) return { error: 'invalid' }; const t = this.now(); const rk = `fb:mr:${uid}:${day(t)}`; const used = ((await this.store.kvGet(rk)) as number | undefined) ?? 0; if (used >= LIMITS.msgPerDay) return { error: 'msg_limit' };
    let res: 'ok' | 'unknown' | 'full' | 'locked' = 'unknown'; await this.store.kvUpdate<Item>(`fb:item:${id}`, (cur) => { if (!cur || cur.uid !== uid) return undefined; if (cur.lock && !cur.lock.reopenedAt) { res = 'locked'; return undefined; } if ((cur.msgs?.length || 0) >= LIMITS.msgsPerItem) { res = 'full'; return undefined; } (cur.msgs ||= []).push({ at: t, from: 'user', text }); cur.uw = true; cur.updatedAt = t; res = 'ok'; return cur; });
    if (res === 'unknown') return { error: 'unknown' }; if (res === 'locked') return { error: 'locked' }; if (res === 'full') return { error: 'too_many_msgs' }; await this.store.kvPut(rk, used + 1); return { ok: true };
  }
  // ---------- yönetici
  private row(i: Item) { return { ...view(i), uid: i.uid, ...(i.sev ? { sev: i.sev } : {}), ...(i.sec ? { sec: true } : {}), ...(i.dupOf ? { dupOf: i.dupOf } : {}), waiting: !!i.uw, msgs: i.msgs?.length || 0, lock: i.lock ?? null }; }
  /** Yetkili iç notu: oyuncuya GÖSTERİLMEZ (mineOne/view içermez). */
  async note(id: string, text: unknown, by: string): Promise<{ ok: true } | Err> { const t0 = str(text, 600); if (t0.length < 2) return { error: 'note_invalid' }; const r = await this.store.kvUpdate<Item>(`fb:item:${id}`, (cur) => { if (!cur) return undefined; (cur.notes ||= []).push({ at: this.now(), by: by.slice(0, 40), text: t0 }); if (cur.notes.length > 100) cur.notes.shift(); return cur; }); return r ? { ok: true } : { error: 'unknown' }; }
  async list(status?: string, o: { cat?: string; waiting?: boolean; canSec?: boolean } = {}) { const l = (await this.store.kvList('fb:item:')).map((x) => x.value as Item).filter((i) => (!status || i.status === status) && (!o.cat || i.cat === o.cat) && (!o.waiting || i.uw) && (o.canSec !== false || !i.sec)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 300); const names = new Map<number, any>(); for (const i of l) if (!names.has(i.uid)) names.set(i.uid, await this.hooks.who?.(i.uid).catch(() => undefined)); return l.map((i) => ({ ...this.row(i), user: names.get(i.uid) ? { username: names.get(i.uid).username, club: names.get(i.uid).club } : null })); }
  async get(id: string, canSec = true) {
    const it = (await this.store.kvGet(`fb:item:${id}`)) as Item | undefined; if (!it || (it.sec && !canSec)) return null; const u = await this.hooks.who?.(it.uid); const others = (await this.mineItems(it.uid)).filter((x) => x.id !== id).slice(0, 10).map((x) => ({ id: x.id, cat: x.cat, title: x.title || x.text.slice(0, 40), status: x.status, reward: rwView(x.rw) }));
    return { ...view(it, true), uid: it.uid, user: u ? { id: u.id, username: u.username, club: u.club } : { id: it.uid }, hist: it.hist, title: it.title ?? null, sub: it.sub ?? null, screen: it.screen ?? null, steps: it.steps ?? null, benefit: it.benefit ?? null, video: it.video ?? null, sec: !!it.sec, sev: it.sev ?? null, dupOf: it.dupOf ?? null, msgs: it.msgs || [], rw: it.rw ?? null, lock: it.lock ?? null, notes: it.notes || [], waiting: !!it.uw, others };
  }
  private async tell(uid: number, key: string, tpl: 'fbUpdate' | 'fbReward', text: string) { try { await this.hooks.notify?.(uid, key, tpl, text); } catch { /* bildirim hatası kaydı bozmaz */ } }
  async moderate(id: string, b: any, by: string): Promise<{ ok: true; status: FStatus } | Err> {
    const st = b?.status; if (!STATUSES.includes(st)) return { error: 'invalid' }; const reply = b?.reply == null ? undefined : redact(String(b.reply)).slice(0, LIMITS.replyMax);
    if (b?.sev != null && !SEVS.includes(b.sev)) return { error: 'invalid' };
    let changed = false; let uid = 0; let hn = 0;
    const r = await this.store.kvUpdate<Item>(`fb:item:${id}`, (cur) => {
      if (!cur) return undefined; const t = this.now(); uid = cur.uid; const prev = cur.status; cur.status = st; const nr = reply !== undefined && reply.trim() !== '' && reply !== cur.reply;
      if (reply !== undefined) cur.reply = reply; if (nr) { (cur.msgs ||= []).push({ at: t, from: 'staff', by: by.slice(0, 40), text: reply! }); delete cur.uw; }
      if (b?.sev) cur.sev = b.sev; if (b?.dupOf === null || b?.dupOf === '') delete cur.dupOf; else if (typeof b?.dupOf === 'string' && /^FB[0-9a-z]{4,24}$/.test(b.dupOf)) cur.dupOf = b.dupOf;
      cur.updatedAt = t; cur.hist.push({ at: t, status: st, by: by.slice(0, 40) }); if (prev !== st || nr) { cur.su = true; changed = true; } hn = cur.hist.length; return cur;
    });
    if (!r) return { error: 'unknown' };
    if (changed) await this.tell(uid, `fb:${id}:${hn}`, 'fbUpdate', `${r.title || 'Başvurun'}: ${STATUS_TR[st as FStatus]}${reply ? ' — yeni cevap var' : ''}`);
    return { ok: true, status: r.status };
  }
  /** Ek bilgi iste / cevap ver: durumu değiştirmeden personel mesajı ekler (status verilirse onu da uygular). */
  async reply(id: string, text: unknown, by: string, status?: unknown): Promise<{ ok: true } | Err> {
    const t0 = str(text, LIMITS.replyMax); if (t0.length < 2) return { error: 'invalid' }; if (status != null && !STATUSES.includes(status as FStatus)) return { error: 'invalid' };
    let uid = 0, title = ''; let hn = 0; let locked = false; const r = await this.store.kvUpdate<Item>(`fb:item:${id}`, (cur) => { if (!cur) return undefined; if (cur.lock && !cur.lock.reopenedAt) { locked = true; return undefined; } const t = this.now(); uid = cur.uid; title = cur.title || ''; (cur.msgs ||= []).push({ at: t, from: 'staff', by: by.slice(0, 40), text: t0 }); cur.reply = t0; delete cur.uw; cur.su = true; cur.updatedAt = t; if (status && status !== cur.status) { cur.status = status as FStatus; cur.hist.push({ at: t, status: status as FStatus, by: by.slice(0, 40) }); } hn = cur.msgs.length; return cur; });
    if (locked) return { error: 'locked' }; if (!r) return { error: 'unknown' }; await this.tell(uid, `fbm:${id}:${hn}`, 'fbUpdate', `${title || 'Başvurun'}: destek ekibinden yeni cevap`); return { ok: true };
  }
  // ---------- ödül
  private async reserve(gold: number, t: number): Promise<boolean> {
    const c = await this.cfg(); const dk = `fb:bud:d:${day(t)}`, wk = `fb:bud:w:${weekKey(t)}`; let okD = false, okW = false;
    await this.store.kvUpdate<number>(dk, (cur) => { const v = cur ?? 0; if (v + gold > c.dailyBudget) return undefined; okD = true; return v + gold; }); if (!okD) return false;
    await this.store.kvUpdate<number>(wk, (cur) => { const v = cur ?? 0; if (v + gold > c.weeklyBudget) return undefined; okW = true; return v + gold; });
    if (!okW) { await this.store.kvUpdate<number>(dk, (cur) => Math.max(0, (cur ?? 0) - gold)); return false; } return true;
  }
  private async release(gold: number, t: number) { await this.store.kvUpdate<number>(`fb:bud:d:${day(t)}`, (cur) => Math.max(0, (cur ?? 0) - gold)); await this.store.kvUpdate<number>(`fb:bud:w:${weekKey(t)}`, (cur) => Math.max(0, (cur ?? 0) - gold)); }
  async budget() { const t = this.now(); const c = await this.cfg(); const d = ((await this.store.kvGet(`fb:bud:d:${day(t)}`)) as number) ?? 0, w = ((await this.store.kvGet(`fb:bud:w:${weekKey(t)}`)) as number) ?? 0; const all = (await this.store.kvList('fb:item:')).map((x) => (x.value as Item).rw).filter(Boolean) as Rw[]; const reserved = all.filter((r) => r.state === 'granted').reduce((a, r) => a + r.gold, 0), claimed = all.filter((r) => r.state === 'claimed').reduce((a, r) => a + r.gold, 0); return { day: d, week: w, dailyBudget: c.dailyBudget, weeklyBudget: c.weeklyBudget, reserved, claimed, remainingDay: Math.max(0, c.dailyBudget - d), remainingWeek: Math.max(0, c.weeklyBudget - w) }; }
  /** Ödül ver: yalnız doğrulanmış, tekrar/kopya işaretsiz, ödüllendirilmemiş başvuru; açık onay + gerekçe; bütçe ve üst sınır atomik denetlenir. */
  async grant(id: string, b: any, by: string): Promise<{ ok: true; reward: { gold: number; dia: number; kind: RKind } } | Err> {
    const c = await this.cfg(); if (!c.rewardOn) return { error: 'reward_off' }; if (b?.confirm !== true) return { error: 'confirm_required' };
    const reason = str(b?.reason, LIMITS.reasonMax); if (reason.length < 3) return { error: 'reason_required' };
    const kind = b?.kind as RKind; if (!KINDS.includes(kind)) return { error: 'invalid' }; const gold = Number(b?.gold ?? c.amounts[kind]), dia = Number(b?.diamonds ?? 0);
    if (!Number.isInteger(gold) || gold < 0 || !Number.isInteger(dia) || dia < 0 || gold + dia <= 0) return { error: 'invalid' }; if (gold > c.grantMaxGold || dia > c.grantMaxDia) return { error: 'over_limit' };
    const it0 = (await this.store.kvGet(`fb:item:${id}`)) as Item | undefined; if (!it0) return { error: 'unknown' };
    if ((kind.startsWith('bug') && it0.cat !== 'bug') || (kind.startsWith('idea') && it0.cat !== 'feature')) return { error: 'kind_mismatch' };
    if (it0.rw) return { error: 'already_rewarded' }; if (!REWARDABLE.includes(it0.status)) return { error: 'not_verified' }; if (it0.dupOf) return { error: 'duplicate_flag' };
    const t = this.now(); let weekClaimed = false; if (kind === 'idea_week') { if (!(await this.store.kvPutIfAbsent(`fb:week:${weekKey(t)}`, { id, by, at: t }))) return { error: 'week_taken' }; weekClaimed = true; }
    const undo = async () => { if (weekClaimed) await this.store.kvDel(`fb:week:${weekKey(t)}`); };
    if (gold > 0 && !(await this.reserve(gold, t))) { await undo(); return { error: 'budget_exceeded' }; }
    let res = 'state' as 'ok' | 'rewarded' | 'state'; let uid = 0; let title = '';
    await this.store.kvUpdate<Item>(`fb:item:${id}`, (cur) => { if (!cur) return undefined; if (cur.rw) { res = 'rewarded'; return undefined; } if (!REWARDABLE.includes(cur.status) || cur.dupOf) return undefined; uid = cur.uid; title = cur.title || ''; cur.rw = { state: 'granted', kind, gold, dia, reason, by: by.slice(0, 40), at: t }; cur.su = true; cur.updatedAt = t; res = 'ok'; return cur; });
    if (res !== 'ok') { if (gold > 0) await this.release(gold, t); await undo(); return { error: res === 'rewarded' ? 'already_rewarded' : 'not_verified' }; }
    await this.store.kvPut(`fb:rwlog:${t.toString(36)}:${id}`, { id, uid, kind, gold, dia, reason, by, at: t });
    this.hooks.audit?.({ method: 'GAME', path: 'feedback.reward', admin: by, target: String(uid), after: { id, kind, gold, dia }, reason, status: 200 });
    const txt = `Tebrikler! Katkın ödüllendirildi. ${gold.toLocaleString('tr-TR')} altın${dia ? ` ve ${dia.toLocaleString('tr-TR')} elmas` : ''} ödülün seni bekliyor.`;
    await this.tell(uid, `fbrw:${id}`, 'fbReward', txt); return { ok: true, reward: { gold, dia, kind } };
  }
  async rewardLog() { return (await this.store.kvList('fb:rwlog:')).map((x) => x.value as any).sort((a, b) => b.at - a.at).slice(0, 200); }
}
