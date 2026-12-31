import { ToastHost } from './ui/Toast';
import { AuthToastHost } from './ui/AuthToast';
import { ResultHost } from './ui/ResultDialog';
import { syncGmInbox } from './game/gmInbox';
import { StarterScreen } from './screens/starter';
import { MarketHub } from './screens/market';
import { setSndFlags } from './ui/sfx';
import { MatchToast } from './ui/MatchToast';
import { TierBanner } from './screens/stadiumTier';
import React, { useEffect } from 'react';
import { getSess, api, useOnlineSession } from './game/online';
import { loadAnn, annList, needsSync, syncLog } from './game/announce';
import { ChatScreen } from './screens/chat';
import { useStaff, refreshMe, clearTags } from './game/staffRoles';
import { useStore } from './game/store';
import { setLang, detectLanguage, onLangChange } from './i18n';
import { CardDefs } from './ui/card';
import { FxOverlay } from './ui/fx';
import { ChampionVideoHost } from './ui/ChampionVideo';
import { ChampTestScreen } from './screens/champTest';
import { WarLive } from './screens/warLive';
import { ArenaScreen } from './screens/arena';
import { ArenaMatchScreen } from './screens/arenaMatch';
import { FeatureIntro } from './ui/FeatureIntro';
import { Specialists } from './screens/specialists';
import { Scout, Camp, Processes, Friendly } from './screens/v34';
import { Icon } from './ui/icons';
import { useUpdate, finishUpdate, retryUpdate, openStore, fmtMb } from './game/appUpdate';
import { Splash, LangSelect, Auth, ClubCreate } from './screens/onboarding';
import { Home, Team, Tactics_, League, Transfer } from './screens/main';
import { Training } from './screens/training';
import { PreMatch, Live, Report, SeasonEnd, Matches, MatchSummary } from './screens/match';
import { Roster, Bench, Picker, Kits, Formations, Skills, Development, Notifications } from './screens/squad';
import { More, Stadium, Finance, Staff, Facilities, Store, Career, Achievements, Profile, Social, Ranking, Online, Settings } from './screens/more';

import { Fans, TicketsScreen, StadiumBiz, ClubShop, Sponsors, Reputation, NewsCenter, FinanceCenter } from './screens/club';
import { SkorX } from './screens/skorx';
import { TeamProfileScreen } from './screens/teamProfile';
import { FixtureList } from './screens/fixtureList';
import { Center, CenterHub } from './screens/center';
import { Discipline } from './screens/discipline';
import { HealthCenter } from './screens/health';
import { FitnessCenter } from './screens/fitness';
import { BoardScreen } from './screens/board';
import { CareerHist } from './screens/careerHist';
import { OppAnalysis } from './screens/oppAnalysis';
import { AwardsScreen } from './screens/awards';
import { Legends } from './screens/legends';
import { BankScreen } from './screens/bank';
import { NationalScreen } from './screens/national';
import { GuideScreen } from './screens/guide';
import { WatchScreen } from './screens/watchlist';
import { TemplatesScreen } from './screens/templates';
import { FanClubScreen } from './screens/fanClub';
import { SupportScreen } from './screens/support';
import { FeedbackScreen } from './screens/feedback';
import { RewardPopup } from './ui/FeedbackUi';
import { WeeklyReward } from './ui/WeeklyReward';
import { SimWelcome } from './ui/SimWelcome';
import { StarterGift } from './ui/StarterGift';
import { BanScreen, ContactScreen } from './screens/banScreen';
import { AccountScreen } from './screens/account';
import { ConfirmHost } from './ui/confirmBox';
import { DiscoverScreen } from './screens/clanDiscoverScreen';
import { ClanViewScreen, InvitesScreen, AppsScreen } from './screens/clanApplyUi';
import { installDeepLinks, takePending, hasPending, takeWidgetGo } from './game/deepLink';
import { installWidgetSync } from './game/widget';
import { getBan, subscribeBan } from './game/banState';
import { GoalsScreen } from './screens/goals';
import { CardsScreen } from './screens/cards';
import { LoansScreen } from './screens/loans';
import { PacksScreen, PackHistScreen, PackAlbumScreen } from './screens/packs';
import { AutoTD } from './screens/autotd';
import { GlobalMarketScreen } from './screens/gmarket';
import { VdWatch, VdDeal } from './screens/vdScreens';
import { FdkScreen } from './screens/fdk';
import { StockScreen } from './screens/stock';
import { CelebrateScreen } from './screens/celebrate';
import { CoachHubScreen } from './screens/coachHub';
import { WageReqScreen } from './screens/wageReq';
import { EmergencyScreen } from './screens/emergency';
import { CommunityScreen } from './screens/community';
import { SeasonPassScreen } from './screens/seasonPass';
import { LiveScoreScreen } from './screens/liveScore';
import { startFriendsLive } from './game/friendsLive';
import { startInterstitial } from './game/adInter';
import { startAdPause } from './game/adPause';
import { GiftPopup } from './ui/GiftPopup';
import { NotifAsk } from './ui/NotifAsk';
import { ClubNameFix } from './ui/ClubNameFix';
import { startRankFx } from './game/rankFx';
import { StaffTeamScreen } from './screens/staffTeam';
import { GiftCodeScreen } from './screens/giftCode';
import { ManagerCareer } from './screens/managerCareer';
import { ComplaintsScreen } from './screens/complaints';
import { ModApplyScreen } from './screens/modApply';
import { useWarSquadSync } from './game/warSquad';
import { TrainXferScreen } from './screens/trainXfer';
import { TransferWindowScreen } from './screens/transferWindow';
import { Jobs } from './screens/jobs';
import { SaveCenter } from './screens/saveSafety';
import { CareerCalendar } from './screens/calendar';
import { ClanCalendar } from './screens/clanCalendar';
import { ManagerHome, NeedTeam } from './screens/managerHome';
import { MyTeams } from './screens/myTeams';
import { StadiumCatalog } from './screens/stadiumCatalog';
import { StadiumSystems } from './screens/stadiumSystems';
import { StaffMarket } from './screens/staffMarket';
import { CupsScreen } from './screens/cups';
import { AwayDigest } from './ui/AwayDigest';
import { useStartupGate, GainHost, CupChampion, SeasonGo } from './ui/Presenter';
import { RotateGate, armLandscapeLock } from './ui/RotateGate';
import { MarketPicker } from './ui/MarketPicker';
import { NewSeasonSplash } from './ui/NewSeasonSplash';
import { PressScreen } from './screens/press';
import { AwayScreen } from './screens/away';
import { WorldMarket } from './screens/worldMarket';
import { ContractCenter } from './screens/contracts';
import { AcademyScreen } from './screens/academy';
import { LockerRoom } from './screens/locker';
import { FriendsScreen } from './screens/friends';
import { AlertHost } from './ui/AlertHost';
import { LiveBubble } from './ui/LiveBubble';
import { ClanContribScreen } from './screens/clanContrib';
import { GlobalRankScreen } from './screens/globalRank';
import { CupMuseum } from './screens/cupMuseum';
import { OfficialSquad } from './screens/officialSquad';
import { Lineups } from './screens/lineups';
import { AssistantRules } from './screens/assistantRules';
import { PrizeHistory } from './screens/prizes';
import { needsTeam } from './game/manager';
import { MiniMatch } from './ui/MiniMatch';
import { AdOverlay } from './screens/adFlow';
import * as MS from './game/matchservice';
import * as EL from './game/errlog';
import * as AS from './game/adminSync';
import { Replays, ReplayView } from './screens/replay';
import { ClanHub, ClanTasks, ClanLedger, ClanTest, ClanStadiumScreen, ClanFacilitiesScreen, ClanStaffScreen, ClanSponsorsScreen } from './screens/clanv2';
import { useGate } from './game/screenGate';
import { startGainWatch } from './game/gainWatch';
import { GateScreen } from './ui/GateScreen';
const PROT_GATE = new Set(['splash', 'lang', 'auth', 'club', 'home', 'settings', 'profile', 'saveSafety', 'feedback', 'support']);
const SCREENS: Record<string, React.ComponentType> = {
  vdwatch: VdWatch, vdDeal: VdDeal,
  splash: Splash, lang: LangSelect, auth: Auth, club: ClubCreate, home: Home, team: Team, tactics: Tactics_, league: League, transfer: Transfer, training: Training,
  clanView: ClanViewScreen, clanInvites: InvitesScreen, clanApps: AppsScreen,
  managerCareer: ManagerCareer, champTest: ChampTestScreen, warLive: WarLive, arena: ArenaScreen, arenaMatch: ArenaMatchScreen, complaints: ComplaintsScreen, modApply: ModApplyScreen, communityVote: () => <FeedbackScreen initialTab="vote" />, trainXfer: TrainXferScreen, chat: ChatScreen, feedback: FeedbackScreen, market: MarketHub, packHist: PackHistScreen, packAlbum: PackAlbumScreen, starter: StarterScreen, prematch: PreMatch, lineups: Lineups, live: Live, report: Report, matchsummary: MatchSummary, replays: Replays, replay: ReplayView, seasonEnd: SeasonEnd, matches: Matches, more: Center, center: Center, centerHub: CenterHub, fixtures: FixtureList, teamProfile: TeamProfileScreen, discipline: Discipline, saveSafety: SaveCenter, calendar: CareerCalendar, stadiumCatalog: StadiumCatalog, stadiumSystems: StadiumSystems, clanStadium: ClanStadiumScreen, clanFacilities: ClanFacilitiesScreen, clanStaff: ClanStaffScreen, clanSponsors: ClanSponsorsScreen, clanCalendar: ClanCalendar, myTeams: MyTeams, officialSquad: OfficialSquad, assistant: AssistantRules, prizes: PrizeHistory, health: HealthCenter, fitness: FitnessCenter, board: BoardScreen, careerHist: CareerHist, oppAnalysis: OppAnalysis, awards: AwardsScreen, legends: Legends, bank: BankScreen, national: NationalScreen, guide: GuideScreen, watchlist: WatchScreen, templates: TemplatesScreen, fanClub: FanClubScreen, support: SupportScreen, contact: ContactScreen, account: AccountScreen, clanDiscover: DiscoverScreen, goals: GoalsScreen, cards: CardsScreen, loans: LoansScreen, packs: PacksScreen, autotd: AutoTD, gmarket: GlobalMarketScreen, fdk: FdkScreen, stock: StockScreen, celebrate: CelebrateScreen, coachHub: CoachHubScreen, wageReq: WageReqScreen, emergency: EmergencyScreen, community: CommunityScreen, seasonPass: SeasonPassScreen, liveScore: LiveScoreScreen, staffTeam: StaffTeamScreen, giftCode: GiftCodeScreen, transferWindow: TransferWindowScreen, jobs: Jobs, stadium: Stadium, finance: FinanceCenter, staff: StaffMarket, cups: CupsScreen, cupMuseum: CupMuseum, facilities: Facilities,
  specialists: Specialists, scout: Scout, friendly: Friendly, camp: Camp, processes: Processes, store: Store, career: Career, achievements: Achievements, press: PressScreen, away: AwayScreen, worldMarket: WorldMarket, contracts: ContractCenter, academy: AcademyScreen, locker: LockerRoom, friends: FriendsScreen, clanContrib: ClanContribScreen, globalRank: GlobalRankScreen, profile: Profile, clan: ClanHub, social: Social, ranking: Ranking, online: Online, settings: Settings, roster: Roster, bench: Bench, picker: Picker, kits: Kits, formations: Formations, skills: Skills, development: Development, notifications: Notifications, fans: Fans, tickets: TicketsScreen, bizs: StadiumBiz, shop: ClubShop, sponsors: Sponsors, reputation: Reputation, news: NewsCenter,  skorx: SkorX, clanTasks: ClanTasks, clanLedger: ClanLedger, clanTest: ClanTest,
};
/** Ekran hatası tüm uygulamayı boşaltmasın: hata kartı + Ana sayfa / Tekrar dene; hata metni görünür (bildirilebilsin). */
class ScreenBoundary extends React.Component<{ screenKey: string; children: React.ReactNode }, { err: Error | null; key: string }> {
  state = { err: null as Error | null, key: this.props.screenKey };
  static getDerivedStateFromError(err: Error) { return { err }; }
  static getDerivedStateFromProps(p: { screenKey: string }, st: { key: string; err: Error | null }) { return p.screenKey !== st.key ? { err: null, key: p.screenKey } : null; }
  componentDidCatch(err: Error) { try { EL.add('screen', err, this.props.screenKey); } catch { /* */ } try { localStorage.setItem('fi_last_error', JSON.stringify({ at: Date.now(), screen: this.props.screenKey, msg: String(err?.message || err).slice(0, 300), stack: String(err?.stack || '').slice(0, 800) })); } catch { /* yok say */ } }
  render() {
    if (!this.state.err) return this.props.children;
    const tr = (useStore.getState().save?.lang || 'tr') === 'tr';
    return <div className="content onb-c" role="alert"><h2 className="gold">{tr ? 'Bu ekran açılamadı' : 'This screen could not open'}</h2><p className="sm mut">{tr ? 'Verilerin güvende. Ana sayfaya dönebilir veya tekrar deneyebilirsin.' : 'Your data is safe. Go home or try again.'}</p><p className="sm mut" style={{ wordBreak: 'break-word' }}>{this.props.screenKey}: {String(this.state.err.message).slice(0, 160)}</p>
      <button className="btn full" onClick={() => useStore.getState().root('home')}>{tr ? 'Ana sayfa' : 'Home'}</button><button className="btn sec full" onClick={() => this.setState({ err: null })}>{tr ? 'Tekrar dene' : 'Try again'}</button></div>;
  }
}
/** V4.3.256: oyunun kendi güncelleme ekranı — önce bu çıkar; Google Play akışı yalnız "Güncelle"ye basınca açılır. Kapatılamaz (zorunlu güncelleme). */
function UpdateStrip() {
  const u = useUpdate(); const tr = (useStore.getState().save?.lang || 'tr') === 'tr'; const [busy, setBusy] = React.useState(false), [tried, setTried] = React.useState(false);
  if (u.state === 'idle' || u.state === 'failed') return null; const pct = u.total > 0 ? Math.min(100, (u.done / u.total) * 100) : 0;
  const go = async () => { if (busy) return; setBusy(true); try { await retryUpdate(); } finally { setBusy(false); setTried(true); } };
  return <div className="upd-gate" style={{ backgroundImage: 'linear-gradient(#050d24d9,#050d24f5),url("./assets/branding/splash-land.webp")' }} role="alertdialog" aria-modal="true" aria-label={tr ? 'Güncelleme gerekli' : 'Update required'}><div className="upd-box"><img src="./assets/branding/logo-512.webp" alt="" /><div className="upd-t">
    {u.state === 'required' ? <><small>{tr ? 'YENİ SÜRÜM HAZIR' : 'NEW VERSION READY'}</small><h3>{tr ? 'Güncelleme gerekli' : 'Update required'}</h3><p>{tr ? 'Futbol İmparatorluğu yenilendi! Oynamaya devam etmek için oyunu güncelle.' : 'Football Empire has been updated! Update the game to keep playing.'}</p><p className="upd-s"><Icon name="shield" size={15} />{tr ? 'Takımın ve ilerlemen korunur.' : 'Your team and progress are safe.'}</p><button className="btn full" disabled={busy} onClick={() => void go()}>{busy ? (tr ? 'Açılıyor…' : 'Opening…') : tr ? 'Güncelle' : 'Update'}</button>{tried && !busy && <button className="upd-l" onClick={() => void openStore()}>{tr ? 'Güncelleme başlamadı mı? Mağaza sayfasını aç' : 'Update did not start? Open the store page'}</button>}</>
      : u.state === 'ready' ? <><h3>{tr ? 'Güncelleme kuruluyor' : 'Installing update'}</h3><p>{tr ? 'Oyun birazdan yeniden açılacak.' : 'The game will reopen shortly.'}</p><button className="btn full" onClick={() => void finishUpdate()}>{tr ? 'Yeniden başlat' : 'Restart'}</button></>
        : <><h3>{tr ? 'Güncelleniyor' : 'Updating'}</h3><p>{u.total > 0 ? `${fmtMb(u.done)} MB / ${fmtMb(u.total)} MB` : '…'}</p><i><u style={{ width: `${pct}%` }} /></i></>}</div></div></div>;
}
export function App() {
  useEffect(() => { armLandscapeLock(); }, []);
  const [guardHit, setGuardHit] = React.useState(() => { try { return AS.blocked(); } catch { return false; } }); // Lucky Patcher/Game Guardian benzeri araç, imza değişikliği, hook: oyun açılmaz
  useEffect(() => { startFriendsLive(); startRankFx(); startAdPause(); startInterstitial(); }, []);
  useEffect(() => { const t = setInterval(() => { try { if (AS.blocked()) setGuardHit(true); } catch { /* */ } }, 15000); return () => clearInterval(t); }, []);
  useEffect(() => { const run = () => { if (!document.hidden && getSess()) void syncGmInbox(); }; const first = setTimeout(run, 4000); const t = setInterval(run, 45_000); return () => { clearTimeout(first); clearInterval(t); }; }, []); // Global Pazar teslimatı: satılan/alınan futbolcular kayıtlara işlenir
  const ban = React.useSyncExternalStore(subscribeBan, getBan);
  const screen = useStore((s) => s.screen), save = useStore((s) => s.save); useWarSquadSync();
  useEffect(() => { const run = () => { if (document.hidden || !getSess()) return; void refreshMe().then(() => { const m = useStaff.getState().me; const key = `${m?.role || ''}|${(m?.perms || []).length}`; if ((window as any).__staffKey !== key) { (window as any).__staffKey = key; clearTags(); } }); }; run(); const iv = setInterval(run, 45_000); document.addEventListener('visibilitychange', run); return () => { clearInterval(iv); document.removeEventListener('visibilitychange', run); }; }, []);
  useEffect(() => { const run = async () => { if (document.hidden || !getSess()) return; if (!(await loadAnn())) return; const st = useStore.getState(); if (st.save && needsSync(st.save as any, annList())) st.mutate((x: any) => { syncLog(x, annList()); }); }; const first = setTimeout(() => void run(), 2500); const i = setInterval(() => void run(), 120_000); const v = () => { if (!document.hidden) void run(); }; document.addEventListener('visibilitychange', v); return () => { clearTimeout(first); clearInterval(i); document.removeEventListener('visibilitychange', v); }; }, [!!save]); // V4.3.112: duyurular → bildirim günlüğü (tek seferlik)
  useEffect(() => { const run = () => { const st = useStore.getState(); const sv: any = st.save; if (document.hidden || !getSess() || !sv || sv.guest) return; void api('POST', '/api/me/level', { level: sv.managerLevel, xp: sv.xp ?? 0 }); }; const first = setTimeout(run, 4000); const i = setInterval(run, 300_000); return () => { clearTimeout(first); clearInterval(i); }; }, [!!save]); // V4.3.113: sunucu doğrulamalı menajer seviyesi düzenli eşitlenir (yalnız klan merkezinde değil)
  const [, force] = React.useReducer((x) => x + 1, 0);
  const session = useOnlineSession();
  useEffect(() => { if (save && !['splash', 'lang', 'auth', 'login', 'onboarding'].includes(screen)) AS.start(); }, [save?.createdAt, session?.token, ['splash', 'lang', 'auth', 'login', 'onboarding'].includes(screen)]);
  useEffect(() => { if (save && session && !['splash', 'auth', 'lang', 'login', 'onboarding'].includes(screen)) { try { const k = `fi.online.owner:${save.createdAt}`; if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ id: session.id, url: session.url })); } catch { /* */ } } }, [save?.createdAt, session?.id, screen]); // profil eşitleme/yedek köprüsü (oturum yoksa sessiz misafir hesabı açılır)
  useEffect(() => { if (save) void import('./game/online').then((o) => { if (o.getSess()) void import('./game/push').then((m) => { void m.setupPush(save.lang || 'tr'); void m.syncPrefs(); }); }); }, [!!save, session?.id]); // bildirim izni/jeton (yalnız oturum + native eklenti varsa)
  useEffect(() => { void import('./game/devGate').then((m) => m.setDemoActive(m.isDemo(save))); }, [save && (save as any).demo]);
  useEffect(() => { if (save) void import('./game/newPlayer').then((m) => m.syncNp()); if (save) void import('./game/rental').then((m) => m.syncRental(save)); if (save) void import('./game/academy').then((m) => m.syncAcad()); void import('./game/sponsors').then((m) => m.syncSponsors()); if (save) void import('./game/ecoCfg').then((m) => m.syncEcoCfg()); if (save) void import('./game/upgrade').then((m) => m.syncUpgCfg()); if (save) void import('./game/seasonCfg').then((m) => m.syncSeasonCfg()); if (save) void import('./game/train').then((m) => m.syncTrainCfg()); if (save) void import('./game/notifLog').then((m) => m.syncNotifCfg()); if (save) void import('./game/careerTime').then((m) => m.syncConfig()); if (save) void import('./game/stadiumTiers').then((m) => m.syncTierCfg()); if (save) void import('./game/varCfg').then((m) => m.syncVarCfg()); }, [!!save]); // yönetim paneli zaman ayarları + sunucu saati ofseti
  // V3.9.1: davet bağlantısı (web yolu / Android App Links). Giriş yoksa beklemeye alınır; giriş sonrası ilgili klan sayfası açılır (üyelik/başvuru kendiliğinden oluşmaz).
  useEffect(() => { void installDeepLinks(); }, []);
  // V4.0.2: ana ekran widget'ı — veri eşitleme + tıklayınca Maçlar sekmesi (kayıt yüklüyse; değilse giriş sonrası)
  useEffect(() => installWidgetSync(), []);
  useEffect(() => { startGainWatch(); }, []);
  useEffect(() => { const open = () => { const st = useStore.getState(); if (!st.save) return; const w = takeWidgetGo(); if (!w) return; void import('./game/widgetNav').then((m) => { const r = m.widgetRoute(st.save as any, w, (() => { try { return MS.isActive(); } catch { return false; } })()); if (r === 'live') void import('./game/openMatch').then((o) => o.openMatch(w.fixture || undefined)); else st.go(r as any); }); }; open(); window.addEventListener('fi-widget', open); const i = setTimeout(open, 1500); return () => { window.removeEventListener('fi-widget', open); clearTimeout(i); }; }, [!!save]);
  useEffect(() => { const open = () => { if (!hasPending()) return; void import('./game/online').then((o) => { if (!o.getSess()) return; const t = takePending(); if (t) useStore.getState().go('clanView', { token: t }); }); }; open(); window.addEventListener('fi-invite', open); const i = setTimeout(open, 1500); return () => { window.removeEventListener('fi-invite', open); clearTimeout(i); }; }, [!!save]);
  useEffect(() => { if (save) MS.recover(); }, [!!save]); // kapanan uygulamada yarım kalan maç: geçen süre deterministik telafi edilir
  useEffect(() => { setLang(save?.lang || detectLanguage()); return onLangChange(force); }, []);
  useEffect(() => { { const th = save?.settings.theme || 'dark'; const mq = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: light)') : null; const apply = () => { document.documentElement.dataset.theme = th === 'system' ? (mq?.matches ? 'light' : 'dark') : th; }; apply(); mq?.addEventListener?.('change', apply); document.documentElement.style.setProperty('--ts', String({ small: 0.9, normal: 1, large: 1.15 }[save?.settings.textScale || 'normal'])); } setSndFlags((save?.settings as any)?.snd); document.body.classList.toggle('reduce', !!save?.settings.reduceMotion); document.body.classList.remove('q-high', 'q-medium', 'q-low'); document.body.classList.add('q-' + (save?.settings.quality || 'high')); }, [save?.settings.theme, save?.settings.textScale, save?.settings.reduceMotion, save?.settings.quality, (save?.settings as any)?.snd]);
  const C = screen === 'team' && save?.pendingClub ? ClubCreate : needsTeam(save, screen) ? NeedTeam : screen === 'home' && save?.pendingClub ? ManagerHome : SCREENS[screen] || Home; // Takım sekmesi: takım henüz kurulmadıysa kurulum ekranı
  const gate = useGate(screen); const GC = gate && !PROT_GATE.has(screen) ? gate : null; // V4.3.160: yönetici kapattıysa Yakında/Bakımda ekranı
  const booted = useStartupGate(screen, !!save); // V4.3.11/218: uyarı, kutlama ve efektler açılış ekranı ve ilk eşitleme bitince, sırayla gelir
  if (ban.banned) return <BanScreen />;
  if (guardHit) return <div className="app" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 24, background: '#081326', color: '#fff', minHeight: '100vh' }}><div><h2 className="gold">{(save?.lang || 'tr') === 'en' ? 'Security violation detected' : 'Güvenlik ihlali tespit edildi'}</h2><p className="sm mut">{(save?.lang || 'tr') === 'en' ? 'A tool that modifies the game (patcher, memory editor or hook) or a modified app was detected on this device. Remove it and reinstall the official app from the store.' : 'Bu cihazda oyunu değiştiren bir araç (yama, bellek düzenleyici, hook) ya da değiştirilmiş uygulama tespit edildi. Aracı kaldırıp uygulamayı resmî mağazadan yeniden yükleyin.'}</p></div></div>;
  return <div className="app"><RotateGate /><UpdateStrip /><ConfirmHost /><ChampionVideoHost /><AuthToastHost />{booted && <><RewardPopup /><AwayDigest /><CupChampion /><GainHost /><SeasonGo /><SimWelcome /><StarterGift /><WeeklyReward /><GiftPopup /><ClubNameFix /><NotifAsk /><FeatureIntro /><AlertHost /><LiveBubble /><MarketPicker /><NewSeasonSplash /></>}<CardDefs /><ScreenBoundary screenKey={screen}>{GC ? <GateScreen screen={screen} g={GC} onBack={() => (useStore.getState().stack.length ? useStore.getState().back() : useStore.getState().root('home'))} /> : <C />}</ScreenBoundary>{booted && <><FxOverlay /><MiniMatch /><MatchToast /><TierBanner /><AdOverlay /></>}<ToastHost /><ResultHost /></div>;
}
