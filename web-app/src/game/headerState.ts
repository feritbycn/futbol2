import { stateOf, type LiveState } from './matchHold';
import { varPending } from './varView';
import type { Save } from './state';
import { clubDef, MY_ID, nextMatchEta } from './state';
import * as Cal from './calendar';
import * as MS from './matchservice';
import * as AB from './autoBanner';
import * as MD from './matchday';

/** Üst bilgi paneli için TEK merkezi durum: normal kariyer paneli ile canlı skor paneli aynı kaynaktan beslenir (maç motoru, otomatik şerit, takvim). Saf fonksiyon → test edilebilir. */
export type HeaderMode = 'normal' | 'live' | 'ended' | 'seasonOver';
export interface Side { id: string; short: string }
export interface HeaderVM {
  mode: HeaderMode; date: string; nextMatch?: string; eta?: { text: string; kind: 'days' | 'secs' | 'matchday' | 'none' };
  live?: { st: LiveState; clock: string; home: Side; away: Side; score: [number, number]; source: 'manual' | 'auto'; reds: [number, number] }; ended?: { home: Side; away: Side; score: [number, number]; source: 'manual' | 'auto' };
}
const clip3 = (x: string) => (x || '').slice(0, 3).toUpperCase();
const sideOf = (s: Save, id: string, short?: string): Side => ({ id, short: clip3(short || (id === MY_ID ? s.club.short : clubDef(s, id)?.short) || id) });
/** Motor dakikası: 56:24 · 90+3' · Uzatma · VAR (bekleyen inceleme). Gerçek simülasyon tick'inden türer (10 tick = 1 dk). */
export function clockText(engine: any, events: any[] = [], tr = true): string {
  const reviews = events.filter((e) => e.type === 'varReview'), decided = new Set(events.filter((e) => e.type === 'varDecision').map((e) => e.data?.reviewId));
  if (reviews.some((e) => !decided.has(e.data?.reviewId)) && !engine.done) return 'VAR';
  if (engine.half >= 3) return tr ? 'Uzatma' : 'Extra time';
  if (engine.extra) return `${engine.minute}+${engine.extra}'`;
  const sec = (engine.tickInHalf % 10) * 6; return `${engine.minute}:${String(sec).padStart(2, '0')}`;
}
/** Sahadan ihraç edilen (kırmızı + ikinci sarı) oyuncu sayısı: gerçek motor durumundan; VAR ile iptal edilen kart sendOff'a hiç ulaşmaz. Yedek/teknik ekip kartları dahil değil. */
export const redsOf = (engine: any): [number, number] => ['home', 'away'].map((sd) => ((engine?.sides?.[sd]?.live || []) as any[]).filter((l) => l.sentOff).length) as [number, number];
/** V3.1/6: GERÇEK kalan süre (oyun içi takvim farkı "3g 12sa" gösterilmez). <1 sa → mm:ss, ≥1 sa → s:dd:ss; 0 → "Maç hazır". */
export const realLeftText = (ms: number): string => { const sec = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60; const p2 = (n: number) => String(n).padStart(2, '0'); return h > 0 ? `${h}:${p2(m)}:${p2(x)}` : `${p2(m)}:${p2(x)}`; };
export function etaOf(s: Save, now: number, tr: boolean): HeaderVM['eta'] {
  const e = nextMatchEta(s, now); if (!e) return { text: '', kind: 'none' };
  if (s.seasonStarted === false) return { text: '—', kind: 'none' }; /* sezon başlamadıysa canlı sayaç yok */
  const mv = MD.view(s, now); if (mv.status !== 'NONE') return mv.ready ? { text: tr ? 'Maç hazır' : 'Match ready', kind: 'matchday' } : { text: realLeftText(mv.waitMs), kind: 'secs' }; /* V3.8: maç günü bariyeri tek otorite */
  if (e.days === 0 && e.hours === 0 && e.md <= e.today) return { text: tr ? 'Maç hazır' : 'Match ready', kind: 'matchday' }; // takvim maç gününde duraklar: sahte geri sayım yok
  if (e.realMs <= 0) return { text: tr ? 'Maç hazır' : 'Match ready', kind: 'matchday' };
  return { text: realLeftText(e.realMs), kind: 'secs' };
}
export function headerVM(s: Save, now = Date.now()): HeaderVM {
  const tr = s.lang !== 'en'; const lg = tr ? 'tr' : 'en'; const date = Cal.dateShort(s, Cal.calRead(s).day, lg);
  const sv = MS.get(); const ban = AB.get();
  if (sv && !sv.finished) { const sc = MS.visibleScore(sv); return { mode: 'live', date, live: { st: varPending(sv.events, sv.engine.done) && !MS.holdNow(now) ? 'var' : stateOf(MS.holdNow(now)), clock: clockText(sv.engine, [], tr), home: sideOf(s, sv.cfg.home.clubId, sv.cfg.home.short), away: sideOf(s, sv.cfg.away.clubId, sv.cfg.away.short), score: [sc[0], sc[1]], source: 'manual', reds: redsOf(sv.engine) } }; }
  if (sv && sv.finished && sv.result) { const sc = sv.result.score; return { mode: 'ended', date, ended: { home: sideOf(s, sv.cfg.home.clubId, sv.cfg.home.short), away: sideOf(s, sv.cfg.away.clubId, sv.cfg.away.short), score: [sc[0], sc[1]], source: 'manual' } }; }
  if (ban) { const h = { id: ban.homeId || MY_ID, short: clip3(ban.home) }, a = { id: ban.awayId || '', short: clip3(ban.away) }; return ban.phase === 'live' ? { mode: 'live', date, live: { st: (ban as any).st || 'play', clock: ban.min != null ? `${ban.min}'` : '', home: h, away: a, score: ban.sc, source: 'auto', reds: ban.reds || [0, 0] } } : { mode: 'ended', date, ended: { home: h, away: a, score: ban.sc, source: 'auto' } }; }
  const e = nextMatchEta(s, now); if (!e) return { mode: 'seasonOver', date };
  return { mode: 'normal', date, nextMatch: Cal.dayMonth(s, e.md, lg), eta: etaOf(s, now, tr) };
}
