// V4.3.218: görsel sıranın ekran bileşenleri (altın/elmas efekti, kupa şampiyonluğu, biten sezonun ekranı) ve açılış kapısı.
import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../game/store';
import type * as GT from '../game/state';
import * as G from '../game/state';
import * as TD from '../game/autoTd';
import * as SF from '../game/seasonFlow';
import * as AS from '../game/adminSync';
import * as CV from '../game/champVideo';
import { getSess } from '../game/online';
import { useToasts } from '../game/toastMgr';
import { usePresent, isBusy, usePend, useTurn, setGate, CLOSED, gains, takeGain } from '../game/present';
import { showGain } from './FeedbackUi';
import { FxView } from './fx';

/** İlk eşitleme sunucudan yanıt alamazsa oyun bekletilmez. */
export const SYNC_WAIT_MS = 6000;
/** Kapı: açılış ekranı bitti + ekran yerleşti (900 ms) + oturum varsa ilk hesap eşitlemesi tamamlandı. */
export function useStartupGate(screen: string, hasSave: boolean): boolean {
  const gate = usePresent((s) => s.gate), busy = usePresent((s) => isBusy(s)); const closed = screen === 'splash' || CLOSED.has(screen);
  useEffect(() => {
    if (closed || !hasSave) { setGate(false); return; } const t0 = Date.now(); let t: any = 0;
    const f = () => { const el = Date.now() - t0; if (el >= 900 && (!getSess() || AS.syncDone() || el >= SYNC_WAIT_MS)) setGate(true); else t = setTimeout(f, 150); }; t = setTimeout(f, 900); return () => clearTimeout(t);
  }, [closed, hasSave]);
  // kısa bildirimler de yükleme ekranında ve bir pencere açıkken bekler (giriş ekranındaki hata iletileri hariç)
  useEffect(() => { useToasts.getState().setHold(screen === 'splash' ? 'all' : isBusy() || (!gate && hasSave && !closed) ? 'soft' : ''); }, [screen === 'splash', busy, gate, hasSave, closed]);
  return gate;
}
/** Altın/elmas artış efekti: bakiye zaten kayıtlıdır; yalnız görsel sırası bekler. */
export function GainHost() {
  usePend((s) => s.v); const live = useStore((s) => s.screen === 'live'); const play = useRef(false); const [n, bump] = useState(0); const g = gains(); const turn = useTurn('gain', play.current || (!live && (g.g > 0 || g.d > 0)));
  useEffect(() => { if (!turn || play.current) return; play.current = true; /* sıra animasyon bitene kadar bırakılmaz */ const r = takeGain(); if (r) showGain(r); setTimeout(() => { play.current = false; bump((x) => x + 1); }, r ? 2700 : 0); }, [turn, n]); /* her kaynak kendi gösterimiyle, art arda */ // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
/** V3/15 + V4.3.97: gerçek kupa şampiyonluğu → bir kez video, ardından kupa kutlaması. "Görüldü" işareti kutlama KAPANINCA yazılır: uygulama yarıda kapanırsa kutlama kaybolmaz, video ise iki kez oynamaz. */
export function CupChampion() {
  const sv = useStore((s) => s.save) as any, mut = useStore((s) => s.mutate), live = useStore((s) => s.screen === 'live'); const arc: any[] = sv?.cups?.archive || []; const seen: Record<string, 1> | undefined = sv?.seenTrophies;
  useEffect(() => { if (sv && !sv.seenTrophies) mut((x: any) => { x.seenTrophies = Object.fromEntries((x.cups?.archive || []).map((a: any) => [a.id, 1])); }); }, [!!sv, !!seen]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = seen ? arc.find((x) => x.place === 'champion' && x.cup !== 'league' && !seen[x.id]) : undefined; const turn = useTurn('cup', !!a && !live); const run = useRef(''); const [tro, setTro] = useState<any>(null);
  useEffect(() => {
    if (!turn || !a || run.current === a.id) return; run.current = a.id;
    const celeb = () => void import('../game/cups').then((C) => setTro({ id: a.id, kind: 'trophy', title: sv.lang !== 'en' ? 'ŞAMPİYON!' : 'CHAMPIONS!', sub: C.CUP_NAME_TR[a.cup as keyof typeof C.CUP_NAME_TR], trophy: a.cup }));
    if (!CV.playReal(sv, `cup:${a.id}`, (fn) => mut(fn), celeb)) celeb();
  }, [turn, a?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return turn && tro && tro.id === a?.id ? <FxView key={tro.id} fx={tro} onClose={() => { setTro(null); mut((x: any) => { (x.seenTrophies ||= {})[tro.id] = 1; }); }} /> : null;
}
/** Teknik ekibin bitirdiği sezon: özet/ödüllerden sonra mevcut Sezon Sonu ekranı bir kez açılır (sezonu kapatma ve yeni sezon kararı yine kullanıcıdadır). */
export function seasonReady(s: GT.Save | null): boolean {
  if (!s || (s as any).pendingClub || !G.seasonOver(s) || !TD.tdRead(s).awaitingNewSeason) return false; const r = SF.seasonRes(s); if (r ? r.celebSeen : (s as any).seasonPrompt === s.season) return false; return G.pendingUserDay(s) === undefined;
}
export function SeasonGo() {
  const ok = useStore((s) => s.screen === 'home' && seasonReady(s.save as GT.Save | null)); const turn = useTurn('seasonGo', ok);
  useEffect(() => { if (!turn) return; const st = useStore.getState(); st.mutate((x: any) => { x.seasonPrompt = x.season; }); st.go('seasonEnd'); }, [turn]); return null;
}
