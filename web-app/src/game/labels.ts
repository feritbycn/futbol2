/** Teknik iş/sistem kimliklerinin kullanıcıya görünen adları (tek kaynak). Ham kimlik ("seat 1", "capacity 1") ekrana yazılmaz. */
import * as S from '@fi/shared';
import { t } from '../i18n';
export const SYS_NAMES: Record<string, [string, string, string]> = {
  capacity: ['Kapasite', 'Capacity', 'Kapasite +%1,2 / seviye (fiziksel tavana kadar)'], seat: ['Koltuk konforu', 'Seat comfort', 'Bilet talebi'], camera: ['Kamera sistemi', 'Camera system', 'Yayın geliri'], broadcast: ['Yayın', 'Broadcast', 'Yayın geliri (720p/1080p/4K)'],
  var: ['VAR', 'VAR', 'Prestij ve yayın geliri; maç adaleti değişmez'], pitch: ['Zemin', 'Pitch', 'Bakım aşınmasını azaltır'], lighting: ['Işık', 'Lighting', 'Bakım aşınması, yayın kalitesi'], security: ['Güvenlik', 'Security', 'Olay/ceza riskini düşürür'],
  vip: ['VIP', 'VIP', 'VIP bilet payı'], screen: ['Dev ekran', 'Big screen', 'Bilet talebi'], roof: ['Çatı', 'Roof', 'Bilet talebi'], sound: ['Ses sistemi', 'Sound', 'Bilet talebi'], heating: ['Isıtma', 'Heating', 'Bilet talebi'], drainage: ['Drenaj', 'Drainage', 'Bakım aşınmasını azaltır'],
  turnstile: ['Turnike', 'Turnstiles', 'Giriş kapasitesi ve güvenlik'], internet: ['İnternet', 'Internet', 'Yayın geliri'], press: ['Basın alanı', 'Press area', 'Yayın geliri'], locker: ['Soyunma odası', 'Locker rooms', 'Tesis kalitesi'], access: ['Erişilebilirlik', 'Accessibility', 'Talep ve güvenlik'],
  health: ['Sağlık', 'Medical', 'Güvenlik'], parking: ['Otopark', 'Parking', 'Bilet talebi'], emergency: ['Acil altyapı', 'Emergency infra', 'Olay/ceza riskini düşürür'],
};
const tid = (id: string) => { const k = `training.${id}`, v = t(k); return v === k ? '' : v; };
const POS_TR = (p: string) => { const k = `pos.${p}`, v = t(k); return v === k ? p : v; };
/** Süreli işin açık adı: "Koltuk konforu 1. seviyeye yükseltildi" gibi cümleler bunun üzerinden kurulur. */
export function jobName(j: Pick<S.TimedJob, 'kind' | 'label' | 'meta'>, tr = true): string {
  const L = (a: string, b: string) => (tr ? a : b); const m = j.meta || {};
  if (j.kind === 'stadsys') { const n = SYS_NAMES[m.sys]; const nm = n ? n[tr ? 0 : 1] : L('Stadyum sistemi', 'Stadium system'); return m.sys === 'var' ? nm : m.sys === 'camera' ? `${nm} · ${S.CAMERAS[m.level] ?? m.level} ${L('kamera', 'cameras')}` : m.sys === 'broadcast' ? `${nm} · ${S.RESOLUTIONS[m.level] ?? m.level}` : `${nm} · ${L('Seviye', 'Level')} ${m.level}`; }
  if (j.kind === 'stadium') return L(`Stadyum genişletme · ${m.stage}. aşama`, `Stadium expansion · stage ${m.stage}`);
  if (j.kind === 'training') { const nm = tid(String(m.tid)) || L('Antrenman programı', 'Training program'); return m.mass ? `${L('Takım', 'Squad')} · ${nm}` : `${j.label.split(' · ')[0]} · ${nm}`; }
  if (j.kind === 'analysis') return `${L('Transfer analizi', 'Transfer analysis')} · ${j.label}`;
  return m.mode === 'youth' ? L('Genç yetenek araştırması', 'Youth scouting') : `${L('Gözlemci araştırması', 'Scouting')}${m.pos ? ` · ${POS_TR(String(m.pos))}` : ''}`;
}
