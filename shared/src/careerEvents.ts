// V4.0.7 Aşama 35: dinamik günlük kariyer olayları — saf kurallar. Olaylar OYUN İÇİ KURGUSALDIR (gerçek sponsor/teklif/maç verisi değildir).
import { hashString } from './rng';
export type EvType = 'press' | 'playtime' | 'sponsor' | 'fanGoal' | 'youth';
export const EV_TYPES: EvType[] = ['press', 'playtime', 'sponsor', 'fanGoal', 'youth'];
export interface EvCfg { enabled: boolean; perDay: number; types: Record<EvType, boolean>; sponsorReward: number; fanReward: number; youthDiscountPct: number; moraleStep: number; minLevel: number; ttlHours: number; version: number; updatedAt: number; by: string }
export const EV_DEFAULTS: EvCfg = { enabled: true, perDay: 2, types: { press: true, playtime: true, sponsor: true, fanGoal: true, youth: true }, sponsorReward: 15_000, fanReward: 8_000, youthDiscountPct: 35, moraleStep: 3, minLevel: 1, ttlHours: 24, version: 1, updatedAt: 0, by: '' };
export function validateEv(c: Partial<EvCfg>): string[] {
  const e: string[] = []; const i = (k: keyof EvCfg, lo: number, hi: number) => { const v = c[k] as any; if (v !== undefined && !(Number.isInteger(v) && v >= lo && v <= hi)) e.push(String(k)); }; i('perDay', 0, 5); i('sponsorReward', 0, 200_000); i('fanReward', 0, 200_000); i('youthDiscountPct', 0, 80); i('moraleStep', 0, 10); i('minLevel', 1, 50); i('ttlHours', 1, 72);
  if (c.types !== undefined && (!c.types || EV_TYPES.some((t) => typeof (c.types as any)[t] !== 'boolean'))) e.push('types'); if (c.enabled !== undefined && typeof c.enabled !== 'boolean') e.push('enabled'); return e;
}
export interface EvCtx { level: number; bench?: { id: string; name: string } | null; youthOk?: boolean }
/** Günün olay türleri: uygun olanlar arasından (hesap, gün) tohumlu, tekrarsız seçim. */
export function pickTypes(uid: number, day: number, cfg: EvCfg, ctx: EvCtx): EvType[] {
  if (!cfg.enabled || ctx.level < cfg.minLevel) return []; const ok = EV_TYPES.filter((t) => cfg.types[t] && (t !== 'playtime' || !!ctx.bench) && (t !== 'youth' || ctx.youthOk !== false)); const out: EvType[] = []; const pool = [...ok]; let h = hashString(`ev:${uid}:${day}`);
  while (out.length < cfg.perDay && pool.length) { const k = h % pool.length; out.push(pool.splice(k, 1)[0]); h = hashString(`${h}:${out.length}`); } return out;
}
