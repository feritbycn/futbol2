/** V4.3.217: canlı skor, "Maça Devam Et", widget ve bildirimden maç açmanın TEK yolu. Karar her zaman maç servisinin o anki durumundan verilir:
 *  sürüyorsa canlı ekran · bittiyse O maçın raporu · oynanmışsa O maçın özeti. "Son maç" varsayımı (history[0]) kullanılmaz. */
import * as MS from './matchservice';
import * as RP from './replay';
import type { Save } from './state';
import { useStore } from './store';

export type Target = { screen: 'live' | 'report' | 'matchsummary' | 'matches'; params?: any };
export function matchTarget(s: Save, fixtureId?: string): Target {
  const v = MS.get();
  if (v && !v.finished && (!fixtureId || v.fixtureId === fixtureId)) return { screen: 'live', params: { fixtureId: v.fixtureId } };
  if (v?.finished && v.result && (!fixtureId || v.fixtureId === fixtureId)) return { screen: 'report', params: { result: v.result, cfg: v.cfg, mySide: v.side } };
  if (fixtureId && MS.fixtureOf(s, fixtureId)?.fx.played) return { screen: 'matchsummary', params: { key: RP.keyOf(s, fixtureId) } };
  if (v && !v.finished) return { screen: 'live', params: { fixtureId: v.fixtureId } };
  return { screen: 'matches' };
}
export function openMatch(fixtureId?: string) { const st = useStore.getState(); if (!st.save) return; MS.advance(); /* geçen süre işlenir: maç bu arada bittiyse canlı ekran değil sonuç açılır */ const t = matchTarget(useStore.getState().save as Save, fixtureId); if (t.screen === 'report') MS.dismiss(); st.go(t.screen as any, t.params); }
