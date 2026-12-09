import express from 'express';
import * as S from '@fi/shared';
import { ClanService } from './clan';
import { WarService } from './war';
import { ROUND_MS } from './tourney';

/** Klan takvimi: GERÇEK sunucu kayıtlarından, UTC zaman damgasıyla. Gösterim Europe/Istanbul (UTC+3) istemcide yapılır.
 *  Kişisel kariyer gününden ve telefon saatinden bağımsızdır: istemciden "şimdi" alınmaz. */
export interface ClanCalEvent { id: string; kind: 'war' | 'war_lock' | 'tour_open' | 'tour_close' | 'tour_draw' | 'tour_round' | 'task_reset' | 'week_close'; ts: number; title: { key: string; args?: Record<string, string | number> }; ref?: string; live?: boolean; status?: string; deeplink?: string }
const DAY = 86_400_000;
export class ClanCalendar {
  constructor(private clans: ClanService, private war: WarService, private now: () => number = Date.now, private roundMs = ROUND_MS) {}
  async events(uid: number, from: number, to: number): Promise<{ tz: string; now: number; events: ClanCalEvent[] } | { error: string }> {
    const cid = await this.clans.clanIdOf(uid); if (!cid) return { error: 'no_clan' }; if (!(to > from) || to - from > 62 * DAY) return { error: 'invalid_range' };
    const out: ClanCalEvent[] = []; const inR = (t: number) => t >= from && t <= to; const now = this.now();
    const nameOf = async (id: number) => ((await this.clans.getPublic(id)) as any)?.name || `#${id}`;
    for (const w of await this.war.listWars(cid)) {
      const opp = w.a === cid ? w.b : w.a; const on = await nameOf(opp);
      if (inR(w.startAt)) out.push({ id: `war:${w.id}`, kind: 'war', ts: w.startAt, title: { key: 'war', args: { size: w.size, opp: on } }, ref: w.id, status: w.status, live: w.status !== 'done' && now >= w.startAt, deeplink: `clan/war/${w.id}` });
      if (w.status === 'scheduled' && inR(w.lockAt)) out.push({ id: `warlock:${w.id}`, kind: 'war_lock', ts: w.lockAt, title: { key: 'war_lock', args: { opp: on } }, ref: w.id, status: w.status });
    }
    for (const t of await this.clans.listTournaments()) {
      const mine = !!t.regs && Object.keys(t.regs).some((k) => t.regs[k]?.clanId === cid || Number(k) === cid); const show = mine || t.status === 'open'; if (!show) continue;
      const base = { ref: t.id, status: t.status, deeplink: `clan/tournament/${t.id}` };
      if (inR(t.opensAt)) out.push({ id: `topen:${t.id}`, kind: 'tour_open', ts: t.opensAt, title: { key: 'tour_open', args: { name: t.name } }, ...base });
      if (inR(t.locksAt)) { out.push({ id: `tclose:${t.id}`, kind: 'tour_close', ts: t.locksAt, title: { key: 'tour_close', args: { name: t.name } }, ...base }); out.push({ id: `tdraw:${t.id}`, kind: 'tour_draw', ts: t.locksAt, title: { key: 'tour_draw', args: { name: t.name } }, ...base }); }
      if (t.run && t.run.phase !== 'done') for (let i = t.run.idx; i < t.run.rounds.length; i++) { const at = t.run.nextAt + (i - t.run.idx) * this.roundMs; if (inR(at)) out.push({ id: `tround:${t.id}:${i}`, kind: 'tour_round', ts: at, title: { key: 'tour_round', args: { name: t.name, round: t.run.rounds[i].name } }, live: now >= at, ...base }); }
    }
    for (let d = S.istDay(from); d <= S.istDay(to) + 1; d++) { const midnight = d * DAY - S.TZ_OFFSET_MS; if (inR(midnight)) out.push({ id: `reset:${d}`, kind: 'task_reset', ts: midnight, title: { key: 'task_reset' } }); const weekStartDay = (S.weekKey(midnight) * 7 - 3); if (d === weekStartDay && inR(midnight)) out.push({ id: `week:${d}`, kind: 'week_close', ts: midnight, title: { key: 'week_close' } }); }
    out.sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id)); return { tz: 'Europe/Istanbul', now, events: out };
  }
}
export function registerClanCal(app: express.Express, cal: ClanCalendar, auth: express.RequestHandler) {
  app.get('/api/clan/calendar', auth, async (q, res) => { // 'now' / 'tz' / istemci saati parametreleri YOK SAYILIR
    const from = Date.parse(String(q.query.from || '')), to = Date.parse(String(q.query.to || '')); if (!Number.isFinite(from) || !Number.isFinite(to)) return res.status(400).json({ error: 'invalid_range' });
    const r: any = await cal.events((q as any).user.id, from, to); res.status(r.error ? (r.error === 'no_clan' ? 404 : 400) : 200).json(r);
  });
}
