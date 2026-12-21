// V3/7: Kulüp Merkezi — 6 görsel kategori, her biri sekmeli yönetim merkezi. Eski route'lar aynen çalışır (alt ekranlar korunur).
import { ROUTE_MAP } from './routeMap';
export const ROUTE_LABEL: Record<string, [string, string]> = {
  teamProfile: ['trophy', 'menu.cupMuseum'],
  fixtures: ['table', 'nav.matches'],
  matches: ['ball', 'nav.matches'],
  oppAnalysis: ['chart', 'nav.matches'],
  fans: ['crowd', 'menu.fans'],
  reputation: ['badge', 'menu.rep'],
  news: ['news', 'menu.news'],
  away: ['clock', 'menu.away'],
  career: ['trend', 'more.career'],
  press: ['press', 'more.press'],
  finance: ['chart', 'menu.finance'],
  bank: ['coin', 'menu.bank'],
  sponsors: ['handshake', 'menu.sponsors'],
  shop: ['shirt', 'menu.shop'],
  store: ['store', 'more.store'],
  stadium: ['stadium', 'more.stadium'],
  tickets: ['ticket', 'menu.tickets'],
  bizs: ['store', 'menu.bizs'],
  facilities: ['building', 'more.facilities'],
  staff: ['staff', 'more.staff'],
  team: ['team', 'nav.team'],
  worldMarket: ['swap', 'menu.worldMarket'],
  contracts: ['handshake', 'menu.contracts'],
  academy: ['team', 'menu.academy'],
  locker: ['team', 'menu.locker'],
  calendar: ['clock', 'menu.calendar'],
  discipline: ['redcard', 'menu.discipline'],
  fdk: ['redcard', 'menu.fdk'],
  health: ['injury', 'menu.health'],
  fitness: ['battery', 'menu.fitness'],
  board: ['star', 'menu.board'],
  careerHist: ['team', 'menu.careerHist'],
  awards: ['trophy', 'menu.awards'],
  legends: ['star', 'menu.legends'],
  national: ['team', 'menu.national'],
  jobs: ['clock', 'menu.jobs'],
  training: ['dumbbell', 'more.training'],
  development: ['star', 'menu.development'],
  transfer: ['swap', 'nav.transfer'],
  transferWindow: ['clock', 'menu.transferWindow'],
  guide: ['star', 'menu.guide'],
  watchlist: ['heart', 'menu.watchlist'],
  templates: ['formation', 'menu.templates'],
  fanClub: ['fans', 'menu.fanClub'],
  support: ['shield', 'menu.support'],
  goals: ['star', 'menu.goals'],
  cards: ['star', 'menu.cards'],
  loans: ['shield', 'menu.loans'],
  packs: ['star', 'menu.packs'],
  packHist: ['star', 'menu.packHist'],
  packAlbum: ['star', 'menu.packAlbum'],
  stock: ['team', 'menu.stock'],
  celebrate: ['trophy', 'menu.celebrate'],
  coachHub: ['staff', 'menu.coachHub'],
  wageReq: ['handshake', 'menu.wageReq'],
  emergency: ['warn', 'menu.emergency'],
  community: ['chat', 'menu.community'],
  seasonPass: ['star', 'menu.seasonPass'],
  autotd: ['clock', 'menu.autotd'],
  gmarket: ['swap', 'menu.gmarket'],
  tactics: ['tactics', 'menu.tactics'],
  formations: ['formation', 'menu.formations'],
  league: ['table', 'more.table'],
  cups: ['trophy', 'menu.cups'],
  cupMuseum: ['medal', 'menu.cupMuseum'],
  ranking: ['trophy', 'nav.ranking'],
  achievements: ['medal', 'more.achievements'],
  online: ['globe', 'more.online'],
  skorx: ['skx', 'SkorX'],
  social: ['chat', 'nav.social'],
  friends: ['chat', 'menu.friends'],
  clan: ['shield', 'nav.clan'],
  clanContrib: ['shield', 'menu.clanContrib'],
  globalRank: ['trophy', 'menu.globalRank'],
  clanCalendar: ['clock', 'menu.clanCalendar'],
  myTeams: ['shield', 'menu.myTeams'],
  officialSquad: ['shield', 'menu.officialSquad'],
  assistant: ['tactics', 'menu.assistant'],
  profile: ['profile', 'profile.title'],
  settings: ['gear', 'more.settings'],
  saveSafety: ['gear', 'menu.saveSafety'],
};
export interface CTab { id: string; tr: string; en: string; routes: string[] }
export interface CCat { id: string; tr: string; en: string; subTr: string; subEn: string; icon: string; art: string; tabs: CTab[] }
export const CENTER_CATS: CCat[] = [
  { id: 'stadium', tr: 'Stadyum ve Tesisler', en: 'Stadium & Facilities', subTr: 'Stadyum, bilet, işletmeler, tesisler', subEn: 'Stadium, tickets, businesses, facilities', icon: 'stadium', art: 'stadium', tabs: [
    { id: 'stadium', tr: 'Stadyum ve tesisler', en: 'Stadium & facilities', routes: ['stadium', 'facilities'] }, { id: 'tickets', tr: 'Bilet ve işletme', en: 'Tickets & business', routes: ['tickets', 'bizs'] }] },
  { id: 'finance', tr: 'Finans', en: 'Finance', subTr: 'Bütçe, banka, sponsor, mağaza', subEn: 'Budget, bank, sponsors, shop', icon: 'coin', art: 'linear-gradient(135deg,#065f46,#06231f 60%,#b8860b)', tabs: [
    { id: 'general', tr: 'Genel', en: 'Overview', routes: ['finance', 'bank'] }, { id: 'sponsors', tr: 'Sponsorlar', en: 'Sponsors', routes: ['sponsors'] }, { id: 'shop', tr: 'Mağaza', en: 'Shop', routes: ['shop', 'store'] }] },
  { id: 'fans', tr: 'Taraftarlar', en: 'Fans', subTr: 'Taraftar, itibar, taraftar kulübü', subEn: 'Fans, reputation, fan club', icon: 'crowd', art: 'linear-gradient(135deg,#1d4ed8,#0b1c55 55%,#7c3aed)', tabs: [
    { id: 'fans', tr: 'Taraftarlar', en: 'Fans', routes: ['fans', 'fanClub'] }, { id: 'rep', tr: 'İtibar', en: 'Reputation', routes: ['reputation'] }] },
  { id: 'mgmt', tr: 'Kulüp Yönetimi', en: 'Club Management', subTr: 'Yönetim kurulu, personel, akademi, koleksiyon', subEn: 'Board, staff, academy, collection', icon: 'shield', art: 'linear-gradient(135deg,#7c2d12,#1c0f08 60%,#2563eb)', tabs: [
    { id: 'board', tr: 'Yönetim', en: 'Board', routes: ['board', 'goals', 'jobs', 'career'] }, { id: 'staff', tr: 'Personel ve akademi', en: 'Staff & academy', routes: ['staff', 'academy'] }, { id: 'away', tr: 'Uzaktayken', en: 'While away', routes: ['away'] }, { id: 'coll', tr: 'Koleksiyon ve Sezon', en: 'Collection & Season', routes: ['packs', 'stock', 'packHist', 'packAlbum', 'seasonPass'] }] },
  { id: 'honors', tr: 'Başarılar ve Müze', en: 'Honours & Museum', subTr: 'Kupalar, ödüller, kariyer, sıralama', subEn: 'Cups, awards, career, rankings', icon: 'trophy', art: 'linear-gradient(135deg,#a16207,#1a1205 55%,#1d4ed8)', tabs: [
    { id: 'ach', tr: 'Başarılar', en: 'Achievements', routes: ['teamProfile', 'achievements', 'awards', 'celebrate'] }, { id: 'car', tr: 'Kariyer ve efsaneler', en: 'Career & legends', routes: ['careerHist', 'legends'] }, { id: 'rank', tr: 'Sıralamalar', en: 'Rankings', routes: ['ranking', 'globalRank'] }, { id: 'museum', tr: 'Kupa müzesi', en: 'Trophy museum', routes: ['cupMuseum'] }] },
  { id: 'social', tr: 'Haberler ve Sosyal', en: 'News & Social', subTr: 'Haberler, basın, arkadaşlar, topluluk', subEn: 'News, press, friends, community', icon: 'chat', art: 'linear-gradient(135deg,#be185d,#2a0a1c 60%,#2563eb)', tabs: [
    { id: 'news', tr: 'Haberler', en: 'News', routes: ['news', 'press'] }, { id: 'soc', tr: 'Sosyal', en: 'Social', routes: ['social', 'friends', 'online'] }, { id: 'com', tr: 'Topluluk', en: 'Community', routes: ['community'] }] },
];
/** Bir route'un Kulüp Merkezi'ndeki kategori/sekmesi (merkez dışı route için null). */
export function centerLoc(route: string): { cat: CCat; tab: CTab } | null { for (const cat of CENTER_CATS) for (const tab of cat.tabs) if (tab.routes.includes(route)) return { cat, tab }; return null; }
/** Arama: 76 route'un tamamı; sonuç hedefi route + ait olduğu ana menü/sekme. */
export function searchRoutes(q: string, label: (k: string) => string): { route: string; text: string; where: string }[] {
  const n = q.trim().toLowerCase(); if (!n) return []; const out: { route: string; text: string; where: string }[] = [];
  for (const [r, [, k]] of Object.entries(ROUTE_LABEL)) { const text = label(k); if (text.toLowerCase().includes(n) || r.toLowerCase().includes(n)) out.push({ route: r, text, where: `${ROUTE_MAP[r]?.main || ''}/${ROUTE_MAP[r]?.tab || ''}` }); }
  return out.slice(0, 30);
}
