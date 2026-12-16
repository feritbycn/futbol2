import * as G from '../game/state';
import * as Cel from '../game/celebrate';
import * as C from '../game/club';
import * as D from '../game/derby';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const NAMES: Record<Cel.CelKind, [string, string]> = { meetup: ['Taraftar buluşması', 'Fan meetup'], signing: ['İmza günü', 'Signing day'], ceremony: ['Stadyum töreni', 'Stadium ceremony'], convoy: ['Şampiyonluk konvoyu', 'Title convoy'], festival: ['Şampiyonluk festivali', 'Title festival'] };
export function CelebrateScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const list = Cel.celOf(s).list;
  const rival = (s as any).clubsInLeague ? D.info(s, C.rivalOf(s) || '') : null;
  return <Page title={L('Kutlama ve Derbi', 'Celebration & Derby')} back>
    {rival && <div className="card"><b>{L('Derbi gerilimi', 'Derby tension')}: {rival.tension}/100</b><div className="muted">{L(rival.fans === 'protest' ? 'Taraftar tepkili' : rival.fans === 'support' ? 'Taraftar destekte' : 'Taraftar sakin', rival.fans)} · {rival.h2h.w}G {rival.h2h.d}B {rival.h2h.l}M</div></div>}
    {!list.length && <p className="muted">{L('Henüz kutlanacak şampiyonluk yok.', 'No title to celebrate yet.')}</p>}
    {list.map((o) => <div key={o.id} className="card"><b>{o.name} · {L('Sezon', 'Season')} {o.season}</b>
      {(Object.keys(Cel.CEL_DEFS) as Cel.CelKind[]).map((k) => { const d = Cel.CEL_DEFS[k], c = Cel.check(s, o.id, k);
        return <button key={k} className="btn sec full" style={{ marginTop: 6 }} disabled={!c.ok && c.err !== 'no_money'} onClick={() => { const r = mut((x: G.Save) => Cel.run(x, o.id, k, d.cost)) as any; notify(r.ok ? L('Kutlama yapıldı', 'Celebrated') + ` +${r.sat}` : L('Yapılamadı: ', 'Failed: ') + r.err); }}>
          {L(...NAMES[k])} · {d.cost.toLocaleString()} Altın · +{d.sat} {L('memnuniyet', 'satisfaction')}{o.main === k ? ' ✓' : ''}</button>; })}</div>)}
  </Page>;
}
