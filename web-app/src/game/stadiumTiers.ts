/** Kademeli stadyum (6 görsel seviye + sınırsız gelişim): altınla küçük geliştirmeler, seviye atlama, haber/bildirim. Tek mutate içinde atomik; aynı istek anahtarı iki kez işlenmez. */
import { noteSpend } from './earnLog';
import * as S from '@fi/shared';
import type { Save } from './state';
import * as C from './club';
import * as G from './state';
import * as P from './packs';
import { getLang } from '../i18n';
import { capacityOf } from './stadium';

export interface Stt { level: number; step: number; total: number; entry: number; post: number; bonus: number; keys: string[]; pending: { level: number; from: number; cap: number; feats: string[]; at: number } | null; fanGain: number; satGain: number }
export { TC } from './stadiumTierCfg';
import { TC } from './stadiumTierCfg';
export const applyTierCfg = (o: any) => { TC.cfg = S.mergeStadTierCfg(o); };
export async function syncTierCfg() { try { const { api } = await import('./online'); const r = await api('GET', '/api/stadium/config'); if (r.ok && r.data?.cfg) applyTierCfg(r.data.cfg); } catch { /* çevrimdışı: varsayılan */ } }

/** Eski kayıt: mevcut kapasite korunur; seviye kapasiteden türer, ilerleme 0'dan başlar (kayıp yok). */
export function ensureStt(s: Save): Stt {
  const x = s as any; if (x.stt) { const t = x.stt as Stt; t.keys ||= []; t.pending ??= null; return t; }
  const cap = capacityOf(s), level = S.levelForCap(cap, TC.cfg);
  x.stt = { level, step: 0, total: 0, entry: cap, post: 0, bonus: 0, keys: [], pending: null, fanGain: 0, satGain: 0 } as Stt; return x.stt;
}
export const tierInfo = (lvl: number) => S.STAD_TIERS[Math.max(1, Math.min(6, lvl)) - 1];
export const tierName = (lvl: number) => (getLang() === 'tr' ? tierInfo(lvl).tr : tierInfo(lvl).en);
export const tierFeats = (lvl: number) => (getLang() === 'tr' ? tierInfo(lvl).featTr : tierInfo(lvl).featEn);
export const tierImg = (lvl: number) => `stadium-tiers/${tierInfo(lvl).img}.webp`;

export interface TierView {
  level: number; name: string; img: string; cap: number; step: number; need: number; pct: number; total: number; modern: number; sat: number; fans: number; occ: number;
  nextGain: number; cost: number; gold: number; canBuy: boolean; maxed: boolean; nextLevel: number | null; nextCapTarget: number | null; remainUpgrades: number; remainGold: number; nextFeats: string[]; satNext: number; post: boolean;
}
export function tierView(s: Save): TierView {
  const t = ensureStt(s), cfg = TC.cfg, cap = capacityOf(s), e = C.ensureEco(s), L = t.level, need = S.needOf(L, cfg);
  const gain = S.stepGain(L, L >= 6 ? t.post : t.step, t.entry, cap, cfg), cost = P.dCost(S.goldFor(L, t.post, cfg)), gold = P.goldOf(s), post = L >= 6;
  let remainGold = 0; if (!post) { for (let i = t.step; i < need; i++) remainGold += cost; }
  const att = (s as any).lastAtt || 0;
  return { level: L, name: tierName(L), img: tierImg(L), cap, step: t.step, need: post ? 0 : need, pct: post ? 100 : Math.floor((t.step / need) * 100), total: t.total, modern: S.modernity(L, t.total), sat: Math.round(e.sat), fans: e.fans, occ: cap ? Math.min(100, Math.round((att / cap) * 100)) : 0,
    nextGain: gain, cost, gold, canBuy: gold >= cost && (post ? cap < cfg.maxCap : true), maxed: post && cap >= cfg.maxCap, nextLevel: post ? null : L + 1, nextCapTarget: post ? null : cfg.targets[L], remainUpgrades: post ? 0 : need - t.step, remainGold, nextFeats: post ? [] : tierFeats(L + 1), satNext: S.satFor(t.total + 1, !post && t.step + 1 >= need, cfg), post };
}
const REACT_TR = ['Taraftarlar yeni stadyumu coşkuyla karşıladı.', 'Tribünlerde bayram havası var.', 'Taraftar grupları büyük memnuniyet bildirdi.'], REACT_EN = ['Fans greeted the new stadium with joy.', 'A festive mood fills the stands.', 'Supporter groups reported great satisfaction.'];
export type UpRes = { ok: true; dup?: boolean; levelUp: boolean; gain: number; cost: number; level: number } | { ok: false; err: string };
let seq = 0; export const newReq = () => `su${Date.now().toString(36)}${(++seq).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
/** Tek işlem: önce tüm kontroller; başarısızlıkta altın/kapasite/ilerleme DEĞİŞMEZ. reqId tekrarında ikinci kez işlenmez. */
export function upgradeTier(s: Save, reqId: string): UpRes {
  const t = ensureStt(s), cfg = TC.cfg; if (reqId && t.keys.includes(reqId)) return { ok: true, dup: true, levelUp: false, gain: 0, cost: 0, level: t.level };
  const cap = capacityOf(s), L = t.level, post = L >= 6; if (post && cap >= cfg.maxCap) return { ok: false, err: 'max' };
  const cost = P.dCost(S.goldFor(L, t.post, cfg)); if (P.goldOf(s) < cost) return { ok: false, err: 'no_gold' };
  const gain = S.stepGain(L, post ? t.post : t.step, t.entry, cap, cfg); s.diamonds -= cost; noteSpend('d_stadium', cost);
  t.bonus += gain; t.total++; if (post) t.post++; else t.step++; if (reqId) { t.keys.push(reqId); t.keys = t.keys.slice(-60); }
  const levelUp = !post && t.step >= S.needOf(L, cfg), e = C.ensureEco(s), tier = G.leagueOf(s.leagueId).tier;
  const fp = S.fanPctFor(t.total, levelUp, cfg); S.fansBump(e, fp, tier); t.fanGain += fp;
  const sg = S.satFor(t.total, levelUp, cfg) * Math.max(0.25, 1 - e.sat / 110); /* azalan getiri */ e.sat = Math.min(100, Math.round((e.sat + sg) * 10) / 10); t.satGain += sg;
  if (levelUp) {
    const from = L, now = capacityOf(s); t.level = L + 1; t.step = 0; t.entry = now; const feats = tierInfo(t.level).featTr; t.pending = { level: t.level, from: cap, cap: now, feats, at: Date.now() };
    S.pushNews(e, { tone: 'pos', icon: 'stadium', key: 'stadtier.news', cat: 'club', ev: `stadlv${t.level}`, img: tierImg(t.level), p: { tier: t.level, from: cap, to: now, react: Math.abs(now + t.total) % 3 } }, s.season, s.round); void from; void import('./push').then((m) => m.relayEvent('stadiumLevel', `lv${t.level}`, { name: tierInfo(t.level).tr, cap: now, ...(typeof location !== 'undefined' && /^https:/.test(location.origin) ? { img: `${location.origin}${location.pathname.replace(/[^/]*$/, '')}assets/${tierImg(t.level)}` } : {}) })).catch(() => undefined);
  }
  return { ok: true, levelUp, gain, cost, level: t.level };
}
export const reactText = (i: number) => (getLang() === 'tr' ? REACT_TR : REACT_EN)[Math.max(0, Math.min(2, i | 0))];
export const takePending = (s: Save) => { const t = ensureStt(s); const p = t.pending; t.pending = null; return p; };
