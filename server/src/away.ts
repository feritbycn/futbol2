// 32/64 "Sen yokken neler oldu?": kullanıcı bazlı OKUNMUŞ İMLEÇ (cursor) + yalnızca gerçekten kaydedilmiş sunucu olayları (klan haberleri, klan kasasına işlenmiş sponsor/ödül/turnuva girişleri).
// Sahte kazanç/maç üretmez; imleç yalnız ileri gider ve gerçek en yüksek kayıt numarasını aşamaz (tekrar gösterme yok).
import type { Store } from './store';
import { ClanService, type LedgerEntry } from './clan';

type Err = { error: string };
interface Cur { news: number; ledger: number; at: number }
const SAFE_NEWS = new Set(['war_result', 'tournament_result', 'tournament_final', 'tournament_draw', 'tournament_round', 'tournament_reg', 'tournament_cancelled', 'league_promotion', 'league_relegation', 'member_join', 'member_leave', 'announcement', 'center_upgrade', 'task_done']);
const GO: Record<string, string> = { war_result: 'clanWar', tournament_result: 'clan', tournament_final: 'clan', tournament_draw: 'clan', tournament_round: 'clan', tournament_reg: 'clan', tournament_cancelled: 'clan', league_promotion: 'clan', league_relegation: 'clan', member_join: 'clan', member_leave: 'clan', announcement: 'news', center_upgrade: 'clanFacilities', task_done: 'clan' };
const LEDGER_SRC = new Set(['sponsor', 'prize', 'tournament']);
export class AwayService {
  constructor(private clans: ClanService, private store: Store) {}
  private async cur(uid: number): Promise<Cur> { return ((await this.store.kvGet(`awaycur:${uid}`)) as Cur | undefined) || { news: 0, ledger: 0, at: 0 }; }
  async digest(uid: number): Promise<{ events: any[]; cursor: Cur; max: { news: number; ledger: number } } | Err> {
    const c = await this.clans.clanOf(uid); if (!c) return { events: [], cursor: await this.cur(uid), max: { news: 0, ledger: 0 } }; const cur = await this.cur(uid); const joined = c.members[uid]?.joinedAt || 0;
    const news: any[] = (await this.store.kvGet(`clannews:${c.id}`)) || []; const led = ((await this.store.kvGet(`clanledger:${c.id}`)) as { entries: LedgerEntry[] } | undefined)?.entries || [];
    const events: any[] = [];
    for (const n of news) if (n.id > cur.news && n.ts >= joined && SAFE_NEWS.has(n.type)) events.push({ key: `n:${n.id}`, kind: 'news', type: n.type, ts: n.ts, go: GO[n.type] || 'clan', data: n.type === 'war_result' ? { result: n.data?.result, mine: n.data?.mine, theirs: n.data?.theirs, opponent: n.data?.opponent } : n.type === 'announcement' ? { text: n.data?.text } : n.type === 'tournament_result' ? { rank: n.data?.rank } : {} });
    for (const l of led) if (l.seq > cur.ledger && l.ts >= joined && l.dir === 'in' && LEDGER_SRC.has(l.source) && !l.reverses) events.push({ key: `l:${l.seq}`, kind: 'finance', type: l.source, ts: l.ts, go: 'clanFinance', data: { amount: l.amount, source: l.source } });
    events.sort((a, b) => b.ts - a.ts); return { events, cursor: cur, max: { news: news.reduce((m, n) => Math.max(m, n.id), 0), ledger: led.reduce((m, l) => Math.max(m, l.seq), 0) } };
  }
  /** V4.3.214 — "Tekrar hoş geldin" özeti: `since` sonrasında KAPANAN klan savaşları (gerçek klan kaydı) + bu hesabın son gösterilen özet anı. Yalnız okur. */
  async welcome(uid: number, since: number, now = Date.now()): Promise<{ seen: number; now: number; wars: { n: number; w: number; d: number; l: number; names: string[] } }> {
    const seen = ((await this.store.kvGet(`awaydig:${uid}`)) as { to: number } | undefined)?.to || 0; const from = Math.max(seen, since, 0); const wars = { n: 0, w: 0, d: 0, l: 0, names: [] as string[] }; const c = await this.clans.clanOf(uid); if (!c) return { seen, now, wars };
    const joined = c.members[uid]?.joinedAt || 0; const news: any[] = (await this.store.kvGet(`clannews:${c.id}`)) || []; const ids = new Set<string>();
    for (const n of news) { if (n.type !== 'war_result' || !(n.ts > from) || n.ts > now || n.ts < joined) continue; const id = String(n.data?.warId || n.id); if (ids.has(id)) continue; ids.add(id); wars.n++; if (n.data?.result === 'W') wars.w++; else if (n.data?.result === 'D') wars.d++; else wars.l++; if (wars.names.length < 5 && n.data?.opponent) wars.names.push(`${n.data.opponent} ${n.data.mine}–${n.data.theirs}`); }
    return { seen, now, wars };
  }
  /** Özet gösterildi: hesap imleci yalnız ileri gider (başka cihaz aynı olayları tekrar göstermez). */
  async welcomeSeen(uid: number, to: number, now = Date.now()): Promise<{ ok: true; to: number }> { const v = Math.min(now, Math.max(0, Math.floor(to))); const r: any = await this.store.kvUpdate(`awaydig:${uid}`, (o: any) => ({ to: Math.max(o?.to || 0, v) })); return { ok: true, to: r?.to ?? v }; }
  /** Okundu işareti: imleç yalnız ileri gider ve gerçek en yüksek kaydı aşamaz (idempotent). */
  async read(uid: number, upto?: { news?: number; ledger?: number }): Promise<{ ok: true; cursor: Cur } | Err> {
    const d = await this.digest(uid); if ('error' in d) return d; const cur = d.cursor; const n = Math.min(d.max.news, Math.max(cur.news, Math.floor(upto?.news ?? d.max.news))), l = Math.min(d.max.ledger, Math.max(cur.ledger, Math.floor(upto?.ledger ?? d.max.ledger)));
    const next = { news: n, ledger: l, at: Date.now() }; await this.store.kvPut(`awaycur:${uid}`, next); return { ok: true, cursor: next };
  }
}
