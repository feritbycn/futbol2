// V4.3.44: OTOMATİK KARAKTER SOHBETİ BAĞLAM DOĞRULAMASI. Bir konuşma başlamadan önce, konuşacak her karakterin (simülasyon hesabı) gerçek durumu
// senaryoyla karşılaştırılır; uyuşmazsa başka senaryo seçilir. Karakter durumu sıralama satırından türetilir: seviye (lvl), klan etiketi (tag → klanda),
// puan sırası (güç/başarı), klan rolü ve başvuru durumu. Simülasyon hesaplarının bekleyen klan başvurusu YOKTUR (bekleyen başvuru iddiası her zaman reddedilir).
export interface BotRow { id: number; lvl?: number; tag?: string; score?: number; [k: string]: any }
export interface BotCtx { lvl: number; inClan: boolean; role: 'leader' | 'member' | 'none'; pending: boolean; rankPct: number; wins: boolean; titles: boolean; strong: boolean; weak: boolean }
const h = (n: number) => Math.abs(Math.round(n) * 2654435761 >>> 0);
/** rows: aynı anda seçilebilir tüm karakterler (sıra yüzdesi için). */
export function botCtx(r: BotRow, all: BotRow[]): BotCtx {
  const sorted = all.map((x) => x.score || 0).sort((a, b) => b - a); const i = Math.max(0, sorted.findIndex((s) => s <= (r.score || 0))); const pct = all.length > 1 ? i / (all.length - 1) : 0.5;
  const inClan = !!(r.tag && String(r.tag).trim()); const role = !inClan ? 'none' : h(r.id) % 6 === 0 ? 'leader' : 'member';
  return { lvl: r.lvl == null ? 99 : Math.max(1, Math.round(r.lvl)), inClan, role, pending: false, rankPct: pct, wins: pct <= 0.4, titles: pct <= 0.12, strong: pct <= 0.25, weak: pct >= 0.5 };
}
/** Konu başına kilit seviyesi: karakter bu seviyeye ulaşmadan o özellik hakkında konuşmaz. */
export const TOPIC_MIN_LVL: Record<string, number> = { akademi: 3, stadyum: 4, taraftar: 4, kupalar: 8, sponsor: 6, banka: 6, milli: 15, otomatik_td: 10, sezon_bileti: 5, kulup_merkezi: 5, gelistirme_xp: 3, klan_kurma: 5, klan_kapasite: 5, klan_uyelik: 5, klan_bagis: 5, klan_kasa: 5, klan_ai: 5, klan_savaslari: 5, klan_gorev: 5, klan_basvuru: 5, klan_sohbet: 5, klan_seviye: 5, klan_ranking: 5, klan_kabul: 5, klan_min: 5, klan_savas_odul: 5, klan_aihire: 5 };
/** Konuyu soran karakter (rol 0) klan ÜYESİ olmalı / OLMAMALI. */
const ASKER_IN = new Set(['klan_kasa', 'klan_bagis', 'klan_gorev', 'klan_sohbet', 'klan_savas_odul', 'klan_aihire']);
const ASKER_OUT = new Set(['klan_kurma', 'klan_basvuru', 'klan_kabul']);
const T = (s: string) => s.toLocaleLowerCase('tr');
const JOIN_ASK = /(klana|klan[a-zçğıöşü]*)\s.*(katıl|girmek|girebil|nasıl gir)|nasıl katıl|katılmak istiyor|nasıl başvur|başvuru nasıl/;
const APP_ACCEPT_ASK = /kabul (edildi|etti|etmedi) mi|kabul edildim mi|başvurum (kabul|onay)\w* (edildi )?mi/;
const APP_CLAIM = /başvurdum|başvuru yaptım|başvurum (var|bekliyo|bekliyor|onay)|başvurumu/;
const APP_ACCEPTED_CLAIM = /başvurum kabul edildi|kabul edildim|beni (aldılar|kabul ettiler)/;
const WIN_CLAIM = /şampiyon(luk|u)?\s*(oldum|yaşadım)|kupa(yı)?\s*(aldım|kazandım)|ligi (kazandım|bitirdim)|birinci(yim|liği aldım)|maçı kazandım|kazandım|üst üste galibiyet/;
const TITLE_CLAIM = /şampiyon(luk|u)?\s*(oldum|yaşadım)|kupa(yı)?\s*(aldım|kazandım)|ligi kazandım/;
const POWER_HIGH = /takımım (çok )?güçlü|gücüm (çok )?yüksek|en güçlü(yüm| takım)/; const POWER_LOW = /takımım (çok )?zayıf|gücüm (çok )?düşük|gücüm yetmiyo/;
const LEADER_CLAIM = /liderim|klanı ben kurdum|klan liderliği bende|yetkili(yim| biriyim)/; const MEMBER_CLAIM = /klanımda|klanımız|klan arkadaş|klan üyesiyim|klandayım/;
const LVL_CLAIM = /seviye(m|si)?\s*(\d{1,3})|(\d{1,3})\.?\s*seviye(yim)?/;
export interface FitResult { ok: boolean; why?: string }
/** lines: [rol, metin][]; ctxs: rol sırasına göre (roles dizisi) karakter durumları; mem: karakterin son 24 saatte konuştuğu konular (uid → konu[]). */
export function scenarioFits(topic: string, lines: [number, string][], roles: number[], ctxs: BotCtx[], mem: (string[] | undefined)[] = []): FitResult {
  const ctxOf = (role: number) => ctxs[roles.indexOf(role)]; const asker = ctxs[0]; if (!asker) return { ok: false, why: 'no_ctx' };
  const gate = TOPIC_MIN_LVL[topic]; if (gate) for (const c of ctxs) if (c.lvl < gate) return { ok: false, why: 'locked_feature' };
  if (ASKER_IN.has(topic) && !asker.inClan) return { ok: false, why: 'asker_not_in_clan' }; if (ASKER_OUT.has(topic) && asker.inClan) return { ok: false, why: 'asker_already_in_clan' };
  if ((mem[0] || []).includes(topic)) return { ok: false, why: 'asker_repeat' }; // aynı karakter aynı konuyu kısa süre içinde ikinci kez sormaz
  const seen: string[] = [];
  for (const [role, text] of lines) {
    const c = ctxOf(role); if (!c) return { ok: false, why: 'no_ctx' }; const t = T(text);
    if (JOIN_ASK.test(t) && c.inClan) return { ok: false, why: 'member_asks_join' }; // klan üyesi/lider katılmayı sormaz
    if (APP_ACCEPT_ASK.test(t)) return { ok: false, why: 'pending_application_missing' }; // bekleyen başvurusu olmayan "kabul edildi mi" demez
    if (APP_ACCEPTED_CLAIM.test(t) ? !c.inClan : APP_CLAIM.test(t) && !c.pending) return { ok: false, why: 'application_claim' };
    if (WIN_CLAIM.test(t) && !c.wins) return { ok: false, why: 'win_claim' }; if (TITLE_CLAIM.test(t) && !c.titles) return { ok: false, why: 'title_claim' };
    if (POWER_HIGH.test(t) && !c.strong) return { ok: false, why: 'power_claim' }; if (POWER_LOW.test(t) && !c.weak) return { ok: false, why: 'power_claim' };
    if (/liderim|klanı ben kurdum|klan liderliği bende/.test(t) && c.role !== 'leader') return { ok: false, why: 'leader_claim' };
    if (MEMBER_CLAIM.test(t) && !c.inClan && !/klanım(a| yok)|klan(a)? (girmek|katıl)/.test(t) && LEADER_CLAIM.test(t) !== true && /klanımda|klan üyesiyim|klandayım/.test(t)) return { ok: false, why: 'member_claim' };
    const m = t.match(LVL_CLAIM); if (m) { const n = Number(m[2] || m[3]); if (n > c.lvl) return { ok: false, why: 'level_claim' }; }
    const n = t.replace(/[^a-zçğıöşü0-9 ]/g, '').trim(); if (seen.includes(n)) return { ok: false, why: 'self_repeat' }; seen.push(n);
  }
  return { ok: true };
}
