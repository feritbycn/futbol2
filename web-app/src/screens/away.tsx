// 32/64 "Sen yokken neler oldu?" ekranı: yerel + sunucu olayları, kartlar ilgili ekrana gider, "Okundu" imleci ilerletir.
import React, { useEffect, useState } from 'react';
import { getLang, t } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import * as G from '../game/state';
import * as A from '../game/away';
import { api, getSess } from '../game/online';
import { newsText } from './club';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const SERVER_TITLE = (e: any) => e.kind === 'finance' ? `${e.type === 'sponsor' ? L('Klan sponsor ödemesi', 'Clan sponsor payment') : e.type === 'prize' ? L('Klan ödülü', 'Clan prize') : L('Turnuva geliri', 'Tournament income')}`
  : e.type === 'war_result' ? `${L('Klan maçı', 'Clan war')} — ${e.data?.mine ?? '?'}–${e.data?.theirs ?? '?'}${e.data?.opponent ? ` (${e.data.opponent})` : ''}` : e.type === 'announcement' ? `${L('Duyuru', 'Announcement')}: ${e.data?.text || ''}` : e.type === 'tournament_result' ? `${L('Turnuva sonucu', 'Tournament result')}${e.data?.rank ? ` — ${e.data.rank}.` : ''}` : t(`v2.news.${e.type}`) !== `v2.news.${e.type}` ? t(`v2.news.${e.type}`) : e.type;
export function AwayScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), go = useStore((x) => x.go), notify = useStore((x) => x.notify); const [srv, setSrv] = useState<any | null>(null); const [tick, setTick] = useState(0);
  useEffect(() => { if (!getSess()) { setSrv({ events: [] }); return; } let ok = true; api<any>('GET', '/api/me/away').then((r) => ok && setSrv(r.ok ? r.data : { events: [] })); return () => { ok = false; }; }, [tick]);
  const local = A.localDigest(s, (k, p) => newsText({ key: k, p })); const events = [...local.map((e) => ({ ...e, src: 'local' as const })), ...((srv?.events || []) as any[]).map((e) => ({ key: e.key, kind: e.kind as string, title: SERVER_TITLE(e), detail: undefined as string | undefined, amount: e.data?.amount as number | undefined, go: e.go as string, tone: (e.kind === 'finance' ? 'pos' : 'neu') as 'pos' | 'neu', src: 'server' as const }))];
  const read = async () => { mut((x) => A.markRead(x as G.Save)); if (getSess() && srv?.max) await api('POST', '/api/me/away/read', { news: srv.max.news, ledger: srv.max.ledger }); notify(L('Okundu olarak işaretlendi', 'Marked as read')); setTick((x) => x + 1); };
  return <Page title={L('Sen yokken neler oldu?', 'While you were away')} back>
    {events.length === 0 ? <div className="card sm mut">{L('Yeni gelişme yok. Yalnızca gerçekten kaydedilmiş olaylar gösterilir; oynamadığınız maç sonucu uydurulmaz.', 'Nothing new. Only recorded events are shown; no results are invented for matches you did not play.')}</div>
      : <><div className="card sm mut">{events.length} {L('yeni gelişme', 'new events')}</div>{events.map((e) => <div key={e.key} className={`news ${e.tone}`}><div className="sp"><div className="nt">{e.title}{e.amount ? ` • +${e.amount.toLocaleString('tr-TR')} Altın` : ''}</div><small>{e.kind === 'finance' ? L('Finans kaydına işlendi', 'Booked to the ledger') : e.src === 'server' ? L('Klan', 'Clan') : L('Kulüp', 'Club')}</small></div><button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => go(e.go)}>{L('Aç', 'Open')}</button></div>)}
        <button className="btn full" style={{ minHeight: 44, marginTop: 8 }} onClick={read}>{L('Okundu işaretle', 'Mark as read')}</button></>}
  </Page>;
}
