// V4.0.7 Aşama 39: Kulüp Parası = ALTIN karşılığı oyun içi dolar. Nakde çevrilemez/aktarılamaz; haftalık sınır + seviye kapısı; tek işlemde altın düşer ve dolar yazılır (idempotent anahtar).
import { noteSpend } from './earnLog';
import { CLUB_MONEY, CLUB_MONEY_WEEKLY_CAP, weekKeyIst } from '@fi/shared';
import type { Save } from './state';
import * as C from './club';
import * as P from './packs';
export const cmOf = (s: Save): { week: number; bought: number; seq: number } => { const a = s as any; const w = weekKeyIst(Date.now()); if (!a.clubMoney || a.clubMoney.week !== w) a.clubMoney = { week: w, bought: 0, seq: a.clubMoney?.seq || 0 }; return a.clubMoney; };
export const cmLeft = (s: Save) => Math.max(0, CLUB_MONEY_WEEKLY_CAP - cmOf(s).bought);
export function buyClubMoney(s: Save, money: number): { ok: boolean; err?: 'unknown' | 'level' | 'weekly_cap' | 'no_gold' } {
  const o = CLUB_MONEY.find((x) => x.money === money); if (!o) return { ok: false, err: 'unknown' }; if (s.managerLevel < o.minLevel) return { ok: false, err: 'level' }; const st = cmOf(s); if (st.bought + o.money > CLUB_MONEY_WEEKLY_CAP) return { ok: false, err: 'weekly_cap' };
  const dc = P.dCost(o.gold); if (P.goldOf(s) < dc) return { ok: false, err: 'no_gold' }; const id = `cm:${s.username}:${st.seq + 1}`; if (!C.book(s, { cat: 'other', amt: o.money, key: id, note: 'clubmoney' } as any)) return { ok: false, err: 'unknown' }; s.diamonds -= dc; noteSpend('d_money', dc); st.seq++; st.bought += o.money; return { ok: true };
}
