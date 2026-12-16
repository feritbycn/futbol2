// 30/64 yaşayan futbol dünyası: haberler yalnız GERÇEK olaylardan (maç sonucu, sakatlık/dönüş, ceza, sıralama, rakip form, transfer, kupa). Haber salt gösterimdir: para/taraftar/moral etkisi yoktur.
import * as S from '@fi/shared';
import type { MatchResult } from '@fi/match-engine';
import type { Save } from './state';
import { MY_ID, clubDef, standings } from './state';
import { ensureEco } from './club';

export interface Snap { inj: string[]; ban: string[] }
export const snapshot = (s: Save): Snap => ({ inj: s.players.filter((p) => p.injury).map((p) => p.id), ban: s.players.filter((p) => p.suspension > 0).map((p) => p.id) });
/** Deterministik 2 rakip (derbi): aynı ligdeki kulüplerden tohumlu seçim. */
export function rivalsOf(s: Save): string[] { const ids = s.clubsInLeague.filter((id) => id !== MY_ID); return [...ids].sort((a, b) => S.hashString(`rv:${s.username}:${a}`) - S.hashString(`rv:${s.username}:${b}`)).slice(0, 2); }
const push = (s: Save, n: { key: string; tone: 'pos' | 'neg' | 'neu'; icon: string; p?: Record<string, string | number>; cat?: S.NewsCat; go?: string; ev: string }) => S.pushNews(ensureEco(s), { ...n, day: undefined }, s.season, s.round, true);
const formOf = (s: Save, id: string) => s.fixtures.filter((f) => f.played && (f.home === id || f.away === id)).sort((a, b) => b.round - a.round).slice(0, 5).map((f) => { const h = f.home === id, gf = h ? f.hg! : f.ag!, ga = h ? f.ag! : f.hg!; return gf > ga ? 'W' : gf === ga ? 'D' : 'L'; });
export function afterMatch(s: Save, f: S.Fixture, res: MatchResult, snap: Snap) {
  const myHome = f.home === MY_ID, side = myHome ? 'home' : 'away', gf = res.score[myHome ? 0 : 1], ga = res.score[myHome ? 1 : 0], opp = myHome ? f.away : f.home, oppName = clubDef(s, opp).name, base = `${s.season}:${f.round}`; const byId = new Map(s.players.map((p) => [p.id, p]));
  if (rivalsOf(s).includes(opp)) push(s, { key: gf > ga ? 'news.derbyWin' : gf < ga ? 'news.derbyLoss' : 'news.derbyDraw', tone: gf > ga ? 'pos' : gf < ga ? 'neg' : 'neu', icon: 'shield', p: { opp: oppName, score: `${gf}–${ga}` }, cat: 'league', go: 'league', ev: `derby:${base}` });
  if (gf - ga >= 4) push(s, { key: 'news.bigWin', tone: 'pos', icon: 'trophy', p: { opp: oppName, score: `${gf}–${ga}` }, cat: 'club', go: 'matches', ev: `big:${base}` });
  else if (ga - gf >= 4) push(s, { key: 'news.heavyLoss', tone: 'neg', icon: 'trend', p: { opp: oppName, score: `${gf}–${ga}` }, cat: 'club', go: 'matches', ev: `heavy:${base}` });
  for (const ps of res.players.filter((x) => x.side === side)) { const p = byId.get(ps.id); if (!p) continue;
    if (ps.goals >= 3) push(s, { key: 'news.hatTrick', tone: 'pos', icon: 'ball', p: { name: p.name, n: ps.goals }, cat: 'club', go: 'team', ev: `hat:${base}:${p.id}` });
    if (ps.red > 0) push(s, { key: 'news.redCard', tone: 'neg', icon: 'redcard', p: { name: p.name }, cat: 'club', go: 'discipline', ev: `red:${base}:${p.id}` }); }
  for (const inj of res.injuries.filter((x) => x.side === side)) { const p = byId.get(inj.playerId); if (p) push(s, { key: 'news.injuryNew', tone: 'neg', icon: 'injury', p: { name: p.name, n: inj.matches }, cat: 'club', go: 'health', ev: `inj:${base}:${p.id}` }); }
  for (const id of snap.inj) { const p = byId.get(id); if (p && !p.injury) push(s, { key: 'news.returnedInj', tone: 'pos', icon: 'injury', p: { name: p.name }, cat: 'club', go: 'team', ev: `rinj:${base}:${id}` }); }
  for (const id of snap.ban) { const p = byId.get(id); if (p && p.suspension <= 0) push(s, { key: 'news.returnedBan', tone: 'pos', icon: 'redcard', p: { name: p.name }, cat: 'club', go: 'discipline', ev: `rban:${base}:${id}` }); }
  const st = standings(s); const leader = st[0]?.id; const e = ensureEco(s) as any; if (leader && e.lastLeader && e.lastLeader !== leader) push(s, { key: 'news.leaderChange', tone: leader === MY_ID ? 'pos' : 'neu', icon: 'table', p: { club: clubDef(s, leader).name }, cat: 'league', go: 'league', ev: `lead:${base}` }); if (leader) e.lastLeader = leader;
  const others = s.fixtures.filter((x) => x.round === f.round && x.played && x.id !== f.id && x.hg != null).sort((a, b) => Math.abs(b.hg! - b.ag!) - Math.abs(a.hg! - a.ag!))[0];
  if (others && Math.abs(others.hg! - others.ag!) >= 4) push(s, { key: 'news.roundBig', tone: 'neu', icon: 'table', p: { home: clubDef(s, others.home).name, away: clubDef(s, others.away).name, score: `${others.hg}–${others.ag}` }, cat: 'world', go: 'league', ev: `rb:${base}` });
}
/** Sonraki rakibin son 5 maç formu (gerçek oynanmış fikstürlerden). Tur ilerledikten sonra çağrılır. */
export function nextOpponentNews(s: Save, nextOpp: string | undefined) {
  if (!nextOpp) return; const fm = formOf(s, nextOpp); if (fm.length < 5) return; const n = clubDef(s, nextOpp).name, ev = `form:${s.season}:${s.round}:${nextOpp}`;
  if (!fm.includes('L')) push(s, { key: 'news.rivalForm', tone: 'neu', icon: 'shield', p: { club: n }, cat: 'league', go: 'prematch', ev }); else if (fm.every((x) => x === 'L')) push(s, { key: 'news.rivalSlump', tone: 'pos', icon: 'trend', p: { club: n }, cat: 'league', go: 'prematch', ev });
}
export const transferNews = (s: Save, kind: 'in' | 'out', name: string, fee: number) => S.pushNews(ensureEco(s), { key: kind === 'in' ? 'news.transferIn' : 'news.transferOut', tone: kind === 'in' ? 'pos' : 'neu', icon: 'swap', p: { name, fee }, cat: 'transfer', go: 'transfer', ev: `tr:${kind}:${s.season}:${s.round}:${name}` }, s.season, s.round, true);

/** V4.3.11: sezon sonu — lig (alt ligler) için yükselenler ve küme düşenler haberi. Kaynak: gerçek final tablosu; sezon başına bir kez. */
export function seasonMovers(s: Save, order: string[], up: number, down: number, hasUp: boolean) {
  const nm = (id: string) => clubDef(s, id).name; const ev = `mv:${s.season}`;
  if (hasUp && up > 0) push(s, { key: 'news.promotedClubs', tone: 'pos', icon: 'trophy', p: { clubs: order.slice(0, up).map(nm).join(', ') }, cat: 'league', go: 'league', ev: `${ev}:up` });
  if (down > 0) push(s, { key: 'news.relegatedClubs', tone: 'neg', icon: 'trend', p: { clubs: order.slice(-down).map(nm).join(', ') }, cat: 'league', go: 'league', ev: `${ev}:dn` });
}
