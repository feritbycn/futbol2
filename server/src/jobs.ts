import * as S from '@fi/shared';
import { Store } from './store';
import { ClanService } from './clan';
import { WarService } from './war';
import { TourneyService } from './tourney';
import { ClanContrib, periodKey } from './clanContrib';

/** Kalıcı iş zamanlayıcı: işler store'da (PostgreSQL'de kv tablosu) tutulur; yeniden başlatmada kaldığı yerden devam eder.
 *  Lease/lock ile aynı işi iki süreç aynı anda çalıştırmaz; her işin 'periyot anahtarı' bir kez çalışır; hatalar kuyruğa yazılır ve yeniden denenir. */
export interface JobDef { name: string; periodKey: (now: number) => string; run: (now: number, periodKey: string) => Promise<void> }
export class Scheduler {
  constructor(private store: Store, private owner = `w${Math.random().toString(36).slice(2, 8)}`, private leaseMs = 60_000, private maxRetries = 5) {}
  private jobs: JobDef[] = [];
  add(j: JobDef) { this.jobs.push(j); return this; }
  async runDue(now: number): Promise<string[]> {
    const ran: string[] = [];
    for (const j of this.jobs) {
      const key = `job:${j.name}`; const st = ((await this.store.kvGet(key)) as { lastKey?: string; leaseUntil?: number; owner?: string; fails?: number; failKey?: string } | undefined) || {}; const pk = j.periodKey(now);
      if (st.lastKey === pk) continue; if (st.leaseUntil && st.leaseUntil > now && st.owner !== this.owner) continue; if ((st.fails || 0) >= this.maxRetries && (!st.failKey || st.failKey === pk)) continue; // deneme sınırı yalnız aynı dönem içindir; yeni dönemde iş yeniden çalışır
      await this.store.kvPut(key, { ...st, leaseUntil: now + this.leaseMs, owner: this.owner });
      const again = (await this.store.kvGet(key)) as typeof st; if (again.owner !== this.owner) continue; // çakışma: diğer işçi kazandı
      try { await j.run(now, pk); await this.store.kvPut(key, { lastKey: pk, fails: 0 }); ran.push(j.name); }
      catch (e: any) { await this.store.kvPut(key, { ...st, leaseUntil: 0, fails: (st.failKey === undefined || st.failKey === pk ? st.fails || 0 : 0) + 1, failKey: pk }); const q: any[] = (await this.store.kvGet('job:errors')) || []; q.push({ job: j.name, at: now, error: String(e?.message || e) }); await this.store.kvPut('job:errors', q.slice(-100)); }
    }
    return ran;
  }
  async errors(): Promise<any[]> { return (await this.store.kvGet('job:errors')) || []; }
}
export function clanJobs(sch: Scheduler, svc: ClanService, store: Store, war?: WarService, tourney?: TourneyService, contrib?: ClanContrib) {
  if (contrib) { sch.add({ name: 'contrib-week', periodKey: (n) => String(S.weekKey(n)), run: async (n) => { await contrib.closePeriod('wk', String(S.weekKey(n) - 1)); } }); sch.add({ name: 'contrib-month', periodKey: (n) => periodKey('mo', n), run: async (n) => { const d = new Date(n + S.TZ_OFFSET_MS); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); await contrib.closePeriod('mo', d.toISOString().slice(0, 7)); } }); }
  if (tourney) sch.add({ name: 'tourney-advance', periodKey: (n) => String(Math.floor(n / 30_000)), run: async () => { await tourney.advance(); } });
  if (war) {
    sch.add({ name: 'war-matchmake', periodKey: (n) => String(Math.floor(n / 5_000)), run: async () => { await war.matchmake(); } });
    sch.add({ name: 'war-advance', periodKey: (n) => String(Math.floor(n / 15_000)), run: async () => { await war.advance(); } });
    /* Eski klan ligi (ilk %25 yükselir / son %25 düşer) kapatıldı: haftalık kapanış işi çalıştırılmaz; geçmiş kayıtlar ve puanlar korunur. */
  }
  sch.add({ name: 'weekly-ranking', periodKey: (n) => String(S.weekKey(n)), run: async (n) => { await svc.closeRankWeek(S.weekKey(n)); } });
  sch.add({ name: 'clan-motivation-drift', periodKey: (n) => String(S.istDay(n)), run: async () => { await svc.driftAll(); } });
  sch.add({ name: 'tournament-lock', periodKey: (n) => String(Math.floor(n / 60_000)), run: async (n) => { await svc.autoLock(n); } });
  sch.add({ name: 'proposal-expiry', periodKey: (n) => String(Math.floor(n / 600_000)), run: async () => { await svc.expireProposals(); } });
  void store; return sch;
}
