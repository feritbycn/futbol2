// 48/64 Bildirim merkezi (sunucu): cihaz jetonu yaşam döngüsü, kategori tercihleri, olay bazlı tek-kez bildirim, uygulama içi kutu ve FCM teslimi.
// FCM anahtarı yoksa gönderici YOKTUR: bildirimler yalnız uygulama içi kutuya düşer ve durum 'fcm_not_configured' raporlanır (anahtar uydurulmaz).
import { mergeNotifCfg } from './notifCfg';
import type { Store } from './store';

export type Cat = 'match' | 'tournament' | 'transfer' | 'health' | 'develop' | 'sponsor' | 'message' | 'clan' | 'system';
export const CATS: Cat[] = ['match', 'tournament', 'transfer', 'health', 'develop', 'sponsor', 'message', 'clan', 'system'];
/** Oyun içi kategoriler (istemcideki NCATS ile aynı): telefon tercihinden bağımsız, hesapta saklanır. */
export const INAPP_CATS = ['match', 'transfer', 'team', 'training', 'finance', 'clan', 'system'] as const;
export type InCat = (typeof INAPP_CATS)[number];
/** Bildirim şablonları (sunucu): FCM metni kullanıcı dilinde (tr/en; diğer diller en'e düşer). İstemci kutuda aynı tpl+params'ı kendi yerelleştirmesiyle de gösterebilir. */
/** Gereksiz sık telefon bildirimi olmasın: kullanıcı başına saatte en çok bu kadar anlık bildirim (gelen kutusuna yine yazılır). */
export const PUSH_HOURLY = 8;
export const TPL = {
  match30: { cat: 'match', tr: ['Maça 30 dakika', '{kind} — {time}'], en: ['30 minutes to kickoff', '{kind} — {time}'] }, match5: { cat: 'match', tr: ['Maça 5 dakika', '{kind} — {time}'], en: ['5 minutes to kickoff', '{kind} — {time}'] },
  matchStart: { cat: 'match', tr: ['Maç başladı', '{kind}'], en: ['Match started', '{kind}'] }, matchResult: { cat: 'match', tr: ['Maç sonucu', '{kind} — {score}'], en: ['Match result', '{kind} — {score}'] },
  stadiumLevel: { cat: 'develop', tr: ['Yeni stadyum açıldı!', '{name} — kapasite {cap}'], en: ['New stadium opened!', '{name} — capacity {cap}'] }, injury: { cat: 'health', tr: ['Önemli sakatlık', '{name} sakatlandı'], en: ['Important injury', '{name} is injured'] }, suspension: { cat: 'health', tr: ['Disiplin kararı', '{name} — ceza aldı'], en: ['Disciplinary decision', '{name} received a suspension'] }, champion: { cat: 'tournament', tr: ['Şampiyonluk!', '{name}'], en: ['Champions!', '{name}'] },
  draw: { cat: 'tournament', tr: ['Turnuva kurası çekildi', '{name}'], en: ['Tournament draw is out', '{name}'] }, prize: { cat: 'tournament', tr: ['Ödül hesabında', '{name}'], en: ['Prize credited', '{name}'] },
  rentalEnd: { cat: 'transfer', tr: ['Kiralık oyuncu süresi bitti', 'Kiralık oyuncunun maçları tamamlandı; eski oyuncun yerine döndü'], en: ['Rental ended', 'Your rental player finished; your original player is back'] },
  transfer: { cat: 'transfer', tr: ['Transfer güncellemesi', '{name}'], en: ['Transfer update', '{name}'] }, discEnded: { cat: 'health', tr: ['Ceza sona erdi', 'Futbolcun kadroya hazır'], en: ['Suspension served', 'Your player is available'] },
  injuryHealed: { cat: 'health', tr: ['Sakatlık geçti', '{name} kadroya hazır'], en: ['Injury recovered', '{name} is available'] }, jobDone: { cat: 'develop', tr: ['Geliştirme tamamlandı', '{name}'], en: ['Development complete', '{name}'] },
  trainDone: { cat: 'develop', tr: ['Antrenman tamamlandı', '{name}'], en: ['Training complete', '{name}'] }, genUp: { cat: 'develop', tr: ['Futbolcun GEN kazandı', '{name}'], en: ['Your player gained OVR', '{name}'] }, clanApply: { cat: 'clan', tr: ['Klan başvurusu geldi', '{name}'], en: ['New clan application', '{name}'] },
  clanAppOk: { cat: 'clan', tr: ['Başvurun kabul edildi', '{name} klanına katıldın'], en: ['Application accepted', 'You joined {name}'] },
  clanAppNo: { cat: 'clan', tr: ['Başvurun sonuçlandı', '{name} klan başvurun kabul edilmedi'], en: ['Application result', 'Your application to {name} was not accepted'] },
  clanInviteJoin: { cat: 'clan', tr: ['Davetin kabul edildi', 'Bir oyuncu davetinle klana katıldı'], en: ['Your invite worked', 'A player joined via your invite'] },
  clanWarRemind: { cat: 'clan', tr: ['Klan savaşı bitmek üzere!', 'Klan savaşının bitmesine 30 dakika kaldı. Maçını oynamayı unutma!'], en: ['Clan war ending soon!', '30 minutes left in the clan war. Do not forget to play your match!'] },
  clanWarAuto: { cat: 'clan', tr: ['Maçın başlatılıyor', 'Klana ait maçın otomatik olarak başlatılıyor. İstersen canlı maça katılabilirsin.'], en: ['Your match is starting', 'Your clan match is starting automatically. You can join the live match.'] },
  clanMatchDone: { cat: 'clan', tr: ['Maçın tamamlandı', 'Klan savaşı maçın tamamlandı. Sonucunu inceleyebilirsin.'], en: ['Match finished', 'Your clan war match is finished. You can review the result.'] },
  clanWarReady: { cat: 'clan', tr: ['Klan maçı için hazır ver', 'Klan maçı için senin hazır vermen bekleniyor. Yeni savaşa katılmak için hazır ol!'], en: ['Get ready for the clan match', 'Your ready confirmation is awaited for the next clan match. Get ready!'] },
  awRenewOk: { cat: 'clan', tr: ['Otomatik Savaş yenilendi', 'Paket yenilendi: {wars} savaş hakkı eklendi ({price} elmas).'], en: ['Auto War renewed', 'Pack renewed: {wars} war rights added ({price} diamonds).'] },
  awRenewLow: { cat: 'clan', tr: ['Otomatik Savaş duraklatıldı', 'Elmas bakiyen yetersiz olduğu için paket yenilenemedi ({price} elmas gerekir).'], en: ['Auto War paused', 'Your diamonds are not enough to renew the pack ({price} needed).'] },
  awRenewConfirm: { cat: 'clan', tr: ['Otomatik yenileme onay bekliyor', 'Paket fiyatı veya içeriği değişti ({wars} savaş, {price} elmas). Yenilemek için yeniden onay ver.'], en: ['Auto renew needs confirmation', 'The pack price or contents changed ({wars} wars, {price} diamonds). Confirm again to renew.'] },
  awRenewOff: { cat: 'clan', tr: ['Otomatik yenileme sona erdi', 'Otomatik yenileme talimatın iptal edildi veya tamamlandı. Kalan savaş hakların korunur.'], en: ['Auto renew ended', 'Your auto-renew instruction ended. Remaining war rights are kept.'] },
  clanWarDone: { cat: 'clan', tr: ['Klan savaşı sonuçlandı', 'Klan savaşının sonucu belli oldu. Klanının performansını incele!'], en: ['Clan war finished', 'The clan war result is in. Review your clan performance!'] },
  arenaInvite: { cat: 'match', tr: ['Dostluk maçı daveti', '{name} seni canlı dostluk maçına çağırıyor. Davet 30 dakika geçerli.'], en: ['Friendly invite', '{name} challenges you to a live friendly. Valid for 30 minutes.'] },
  arenaStart: { cat: 'match', tr: ['Dostluk maçın başladı', '{name} davetini kabul etti. Sen gelene kadar takımını asistan yönetir.'], en: ['Your friendly has started', '{name} accepted. The assistant runs your team until you join.'] },
  wkReward: { cat: 'tournament', tr: ['Haftalık ödülün hazır!', '{text}'], en: ['Weekly reward ready!', '{textEn}'] },
  clanTeam: { cat: 'clan', tr: ['Savaş ekibine seçildin', '{name} {size}v{size} ekibindesin; rakip aranıyor'], en: ['Picked for a war team', 'You are in the {name} {size}v{size} team; searching for an opponent'] },
  clanPair: { cat: 'clan', tr: ['Klan savaşı başladı!', 'Klan savaşı başladı! Rakibin belirlendi. Klanına katkı sağlamak için maçını oyna.'], en: ['Clan war started!', 'Clan war started! Your opponent is set. Play your match to help your clan.'] },
  hireFunds: { cat: 'clan', tr: ['Klan kasası yetersiz', '{name}'], en: ['Clan treasury is short', '{name}'] }, hireEnd: { cat: 'clan', tr: ['Yapay zekâ oyuncusu ayrıldı', '{name}'], en: ['AI player left', '{name}'] },
  clanAiRules: { cat: 'clan', tr: ['Yapay zekâ takım kadronuz güncellendi', 'Yeni klan seviye kuralları nedeniyle yapay zekâ takım kadronuz güncellendi. Klan seviyenize uygun kiralama haklarınız yeniden düzenlendi.'], en: ['Your AI team squad was updated', 'Your AI teams were updated under the new clan level rules. Your hiring slots now match your clan level.'] },
  clanCdEnd: { cat: 'clan', tr: ['Klan bekleme süresi bitti', 'Klan değiştirme bekleme süren sona erdi. Artık yeni bir klana katılabilirsin!'], en: ['Clan wait over', 'Your clan switch cooldown has ended. You can join a new clan now!'] },
  adminSec: { cat: 'system', tr: ['Yönetim paneli güvenlik uyarısı', '{name}'], en: ['Admin panel security alert', '{name}'] }, roleChange: { cat: 'system', tr: ['Yönetim görevin güncellendi', '{name}'], en: ['Your staff role changed', '{name}'] }, penaltyReq: { cat: 'system', tr: ['Yeni ceza talebi', '{name}'], en: ['New penalty request', '{name}'] }, penaltyDecision: { cat: 'system', tr: ['Ceza talebi sonuçlandı', '{name}'], en: ['Penalty request decided', '{name}'] }, sanction: { cat: 'system', tr: ['Hesabına yaptırım uygulandı', '{name}'], en: ['A sanction was applied', '{name}'] },
  sponsor: { cat: 'sponsor', tr: ['Sponsor güncellemesi', '{name}'], en: ['Sponsor update', '{name}'] }, dm: { cat: 'message', tr: ['Yeni özel mesaj', 'Yeni bir mesajın var'], en: ['New private message', 'You have a new message'] }, liveMatch: { cat: 'match', tr: ['Gerçek maç', '{t}'], en: ['Real match', '{t}'] }, transferWin: { cat: 'transfer', tr: ['Transfer dönemi uyarısı', '{t}'], en: ['Transfer window alert', '{t}'] }, system: { cat: 'system', tr: ['Bildirim', '{name}'], en: ['Notification', '{name}'] },
  simClanOk: { cat: 'clan', tr: ['Klanımıza Hoş Geldin!', '{name} klanına yaptığın başvuru kabul edildi. Artık klanımızın bir üyesisin. Birlikte yeni zaferlere!'], en: ['Welcome to our clan!', 'Your application to {name} was accepted. You are now a member. Here is to new victories!'] }, simClanNo: { cat: 'clan', tr: ['Klan başvurun reddedildi', '{name}: {reason}'], en: ['Clan application declined', '{name}: {reason}'] },
  modRejected: { cat: 'system', tr: ['Moderatörlük başvurun sonuçlandı', 'Başvurun bu sefer kabul edilmedi. {reason}'], en: ['Moderator application update', 'Your application was not accepted this time. {reason}'] },
  cvoteStart: { cat: 'system', tr: ['Topluluk Oylaması Başladı!', 'Oyunun geleceğine sen karar ver: {title}'], en: ['Community vote started!', 'Decide the future of the game: {title}'] }, cvoteWin: { cat: 'system', tr: ['Önerin oylamayı kazandı!', '{title} önerin oylamayı kazandı. Ödülün: {gold} altın.'], en: ['Your suggestion won!', 'Your suggestion {title} won the vote. Reward: {gold} gold.'] }, cvoteEnd: { cat: 'system', tr: ['Topluluk Oylaması sonuçlandı', '{title} oylamasının sonuçları açıklandı.'], en: ['Community vote results', 'Results for {title} are in.'] },
  modAccepted: { cat: 'system', tr: ['Moderatörlük başvurun kabul edildi', 'Tebrikler! Moderatörlük başvurun kabul edildi. Futbol İmparatorluğu yönetim ekibine hoş geldin!'], en: ['Moderator application accepted', 'Congratulations! Your moderator application was accepted. Welcome to the Football Empire team!'] }, modReward: { cat: 'system', tr: ['Haftalık moderatör ödülün hazır!', '{text}'], en: ['Weekly moderator reward ready!', '{text}'] },
  reportResult: { cat: 'system', tr: ['Şikâyetin sonuçlandı', '{name}'], en: ['Your report was resolved', '{name}'] }, fbUpdate: { cat: 'system', tr: ['Hata & Öneri', '{name}'], en: ['Bugs & Ideas', '{name}'] }, fbReward: { cat: 'system', tr: ['Ödül kazandın!', '{name}'], en: ['You won a reward!', '{name}'] }, gift: { cat: 'system', tr: ['Hediye kazandın!', '{name}'], en: ['You received a gift!', '{name}'] },
} as const;
export type Tpl = keyof typeof TPL;
export interface Msg { tpl: Tpl; go: string; /** Şablonun kategorisi yerine geçer (ör. klan savaşı hatırlatması) */ cat?: Cat; params?: Record<string, string | number>; /** Kullanıcının açık Tamam onayı gereken uyarı (oyun içi onaylı pencere). Telefon bildirimine dokunmak onay yerine GEÇMEZ. */ ack?: boolean }
export interface Device { token: string; platform: 'android' | 'ios' | 'web'; at: number; lastOk?: number; lang?: string }
export interface Prefs { enabled: boolean; cats: Record<Cat, boolean>; /** Oyun içi kategoriler; hiç kaydedilmediyse null (istemci kendi kaydını yükler) */ inapp: Record<InCat, boolean> | null }
export interface InboxItem extends Omit<Msg, 'cat'> { cat: Cat; title: string; body: string; id: string; key: string; at: number; read: boolean; requiresAck?: boolean; ackAt?: number; push: 'sent' | 'skipped_pref' | 'no_device' | 'not_configured' | 'failed' | 'queued' | 'throttled' }
export type SendResult = 'ok' | 'unregistered' | 'error';
export interface FcmSender { send(token: string, m: { title: string; body: string; data: Record<string, string>; image?: string }): Promise<SendResult> }
type Err = { error: string };
const MAX_DEVICES = 5, INBOX_MAX = 100;
const DEFAULT_PREFS = (): Prefs => ({ enabled: true, cats: Object.fromEntries(CATS.map((c) => [c, true])) as Record<Cat, boolean>, inapp: null });

export class PushService {
  private chain: Promise<unknown> = Promise.resolve();
  /** go: izinli ekran kimlikleri (deep link doğrulaması); biçim: ekran veya ekran/kimlik. */
  constructor(private store: Store, private now: () => number = Date.now, private sender?: FcmSender, private screens: Set<string> = new Set()) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  configured() { return !!this.sender; }
  private validGo(go: string) { const [scr, id] = go.split('/'); return /^[A-Za-z]{2,30}$/.test(scr) && (!id || /^[A-Za-z0-9_.:-]{1,60}$/.test(id)) && (this.screens.size === 0 || this.screens.has(scr)); }
  // ---- cihaz jetonları: kayıt (aynı jeton tek kullanıcıda), yenileme, çıkışta silme, geçersiz jetonun temizlenmesi
  async register(uid: number, o: { token: string; platform: Device['platform']; lang?: string }): Promise<{ ok: true; devices: number } | Err> {
    if (typeof o.token !== 'string' || o.token.length < 20 || o.token.length > 4096 || !['android', 'ios', 'web'].includes(o.platform)) return { error: 'invalid' };
    return this.lock(async () => {
      const owner = (await this.store.kvGet(`pushtok:${o.token}`)) as number | undefined; if (owner && owner !== uid) { const old = ((await this.store.kvGet(`pushdev:${owner}`)) || []) as Device[]; await this.store.kvPut(`pushdev:${owner}`, old.filter((d) => d.token !== o.token)); } // cihaz hesabı değişti: eski kullanıcı bildirim almaz
      const l = ((await this.store.kvGet(`pushdev:${uid}`)) || []) as Device[]; const rest = l.filter((d) => d.token !== o.token); rest.push({ token: o.token, platform: o.platform, at: this.now(), lang: o.lang === 'en' ? 'en' : 'tr' }); const keep = rest.slice(-MAX_DEVICES);
      await this.store.kvPut(`pushdev:${uid}`, keep); await this.store.kvPut(`pushtok:${o.token}`, uid); return { ok: true as const, devices: keep.length };
    });
  }
  async unregister(uid: number, token: string) { return this.lock(async () => { const l = ((await this.store.kvGet(`pushdev:${uid}`)) || []) as Device[]; await this.store.kvPut(`pushdev:${uid}`, l.filter((d) => d.token !== token)); if ((await this.store.kvGet(`pushtok:${token}`)) === uid) await this.store.kvDel(`pushtok:${token}`); return { ok: true as const }; }); }
  async devices(uid: number) { return ((await this.store.kvGet(`pushdev:${uid}`)) || []) as Device[]; }
  // ---- tercihler
  async prefs(uid: number): Promise<Prefs> { const p = (await this.store.kvGet(`pushpref:${uid}`)) as Partial<Prefs> | undefined; const d = DEFAULT_PREFS(); const nc = mergeNotifCfg(await this.store.kvGet('notifcfg')); const cats = { ...d.cats, ...(nc.pushDefaults as any), ...(p?.cats || {}) }; /* V4.3.216: klan ayrı kategori oldu; eski tercihte klan savaşı "turnuva" altındaydı → kullanıcının seçimi aynen devralınır */ if (p?.cats && typeof p.cats.clan !== 'boolean' && typeof p.cats.tournament === 'boolean') cats.clan = p.cats.tournament; return { enabled: p?.enabled ?? d.enabled, cats, inapp: p?.inapp || null }; }
  async setPrefs(uid: number, o: { enabled?: boolean; cats?: Partial<Record<Cat, boolean>>; inapp?: Partial<Record<InCat, boolean>> }): Promise<Prefs> { return this.lock(async () => { const cur = await this.prefs(uid); if (typeof o.enabled === 'boolean') cur.enabled = o.enabled; for (const c of CATS) if (typeof o.cats?.[c] === 'boolean') cur.cats[c] = o.cats[c]!; if (o.inapp) { const n = Object.fromEntries(INAPP_CATS.map((c) => [c, cur.inapp?.[c] ?? true])) as Record<InCat, boolean>; for (const c of INAPP_CATS) if (typeof o.inapp[c] === 'boolean') n[c] = o.inapp[c]!; cur.inapp = n; } await this.store.kvPut(`pushpref:${uid}`, cur); return cur; }); }
  // ---- bildirim: olay anahtarı (key) başına kullanıcıya TEK KEZ (çift bildirim yok)
  async notify(uid: number, key: string, m: Msg): Promise<{ ok: true; dup: boolean; push: InboxItem['push'] } | Err> {
    const tp = TPL[m.tpl]; if (!tp || (m.go !== '' && !this.validGo(m.go))) return { error: 'invalid' }; const cat = (m.cat || tp.cat) as Cat;
    return this.lock(async () => {
      if (!(await this.store.kvPutIfAbsent(`pushev:${uid}:${key}`, this.now()))) return { ok: true as const, dup: true, push: 'skipped_pref' as const };
      const pr = await this.prefs(uid); const devs = await this.devices(uid); let push: InboxItem['push'] = 'queued';
      const hk = `pushrate:${uid}:${Math.floor(this.now() / 3600_000)}`; const sentH = ((await this.store.kvGet(hk)) ?? 0) as number;
      if (!pr.enabled || !pr.cats[cat]) push = 'skipped_pref'; else if (sentH >= (mergeNotifCfg(await this.store.kvGet('notifcfg')).pushHourly ?? PUSH_HOURLY)) push = 'throttled'; else if (!devs.length) push = 'no_device'; else if (!this.sender) push = 'not_configured';
      else { let any = false, fail = false; const keep: Device[] = []; for (const d of devs) { const [title, body] = this.render(m, d.lang); const r = await this.sender.send(d.token, { title, body, data: { go: m.go, key, cat }, image: typeof m.params?.img === 'string' && /^https:\/\/[^\s]+$/.test(m.params.img) ? m.params.img : undefined }); if (r === 'unregistered') { await this.store.kvDel(`pushtok:${d.token}`); continue; } keep.push(d); if (r === 'ok') { any = true; d.lastOk = this.now(); } else fail = true; } if (keep.length !== devs.length || any) await this.store.kvPut(`pushdev:${uid}`, keep); push = any ? 'sent' : fail ? 'failed' : 'no_device'; }
      if (push !== 'skipped_pref' && push !== 'throttled' && push !== 'no_device' && push !== 'not_configured') await this.store.kvPut(hk, sentH + 1);
      const inbox = ((await this.store.kvGet(`inbox:${uid}`)) || []) as InboxItem[]; const [ti, bo] = this.render(m, devs[0]?.lang); inbox.unshift({ id: `${this.now().toString(36)}${inbox.length}`, key, at: this.now(), read: false, push, title: ti, body: bo, ...m, cat, requiresAck: !!m.ack, ackAt: undefined }); await this.store.kvPut(`inbox:${uid}`, inbox.slice(0, INBOX_MAX));
      return { ok: true as const, dup: false, push };
    });
  }
  private render(m: Msg, lang = 'tr'): [string, string] {
    const en = lang === 'en', t = TPL[m.tpl][en ? 'en' : 'tr']; const p: Record<string, any> = { ...(m.params || {}) };
    if (p.kind === 'war') p.kind = en ? 'Clan war' : 'Klan savaşı'; if (p.tr && p.en) p.t = en ? p.en : p.tr; if (typeof p.at === 'number') p.time = new Date(p.at + 3 * 3600_000).toISOString().slice(11, 16); // İstanbul saati (UTC+3)
    const f = (s: string) => s.replace(/\{(\w+)\}/g, (_, k) => String(p[k] ?? '')); return [f(t[0]), f(t[1])];
  }
  async inbox(uid: number) { return ((await this.store.kvGet(`inbox:${uid}`)) || []) as InboxItem[]; }
  async markRead(uid: number, ids: string[] | 'all') { return this.lock(async () => { const l = await this.inbox(uid); for (const i of l) if (ids === 'all' || ids.includes(i.id)) i.read = true; await this.store.kvPut(`inbox:${uid}`, l); return { ok: true as const, unread: l.filter((i) => !i.read).length }; }); }
  /** Tamam onayı: yalnız KENDİ gelen kutusundaki öğeler; idempotent (ilk onay zamanı korunur). Okundu işareti onay yerine geçmez. */
  async ack(uid: number, ids: string[]) { return this.lock(async () => { const l = await this.inbox(uid); let n = 0; for (const i of l) if (ids.includes(i.id) && !i.ackAt) { i.ackAt = this.now(); i.read = true; n++; } if (n) await this.store.kvPut(`inbox:${uid}`, l); return { ok: true as const, acked: n, pending: l.filter((i) => i.requiresAck && !i.ackAt).length }; }); }
  async status(uid: number) { return { fcm: this.configured() ? 'configured' : 'fcm_not_configured', devices: (await this.devices(uid)).length, unread: (await this.inbox(uid)).filter((i) => !i.read).length }; }
}

/** Klan lig karşılaşması hatırlatıcıları (başlamadan 30 ve 5 dk, sonuç). Olay anahtarı kullanıcı başına tek kez; iş tekrar çalışsa bile çift bildirim üretmez. */
export async function pumpWarNotices(push: PushService, wars: { listWars(): Promise<any[]> }, now: number) {
  let n = 0;
  for (const w of await wars.listWars()) {
    const users: number[] = [...new Set<number>([...(w.rosterA || []), ...(w.rosterB || [])])].filter((u) => u > 0); if (!users.length) continue; const dt = w.startAt - now;
    if (w.status !== 'done' && dt > 0 && dt <= 30 * 60_000) for (const u of users) { const r: any = await push.notify(u, `w30:${w.id}`, { tpl: 'match30', go: 'clanCalendar', cat: 'clan', params: { kind: 'war', at: w.startAt } }); if (r.ok && !r.dup) n++; }
    if (w.status !== 'done' && dt > 0 && dt <= 5 * 60_000) for (const u of users) { const r: any = await push.notify(u, `w5:${w.id}`, { tpl: 'match5', go: 'clanCalendar', cat: 'clan', params: { kind: 'war', at: w.startAt } }); if (r.ok && !r.dup) n++; }
    if (w.status === 'done' && w.result && now - w.startAt < 6 * 3600_000) for (const u of users) { const r: any = await push.notify(u, `wr:${w.id}`, { tpl: 'matchResult', go: 'clanCalendar', cat: 'clan', params: { kind: 'war', score: `${w.result.a}-${w.result.b}` } }); if (r.ok && !r.dup) n++; }
  }
  return n;
}
