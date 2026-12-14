// Widget tıklaması → güvenli rota. Fixture kimliği güncel/oynanmamış maçla eşleşmezse Maçlar'a düşer (eski kart tıklaması hiçbir şeyi değiştirmez).
import * as G from './state';
import type { WidgetTarget } from './deepLink';
export function widgetRoute(s: G.Save, w: { to: WidgetTarget; fixture: string }, active = false): string {
  if (w.to === 'matches' || w.to === 'training') return w.to === 'training' ? 'training' : 'matches';
  const f = G.myFixture(s); const fresh = !!f && !f.played && (!w.fixture || f.id === w.fixture);
  if (w.to === 'live') return active ? 'live' : 'matches';
  return fresh ? (w.to === 'lineups' ? 'lineups' : 'prematch') : 'matches';
}
