import { useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as V34 from '../game/v34';
import { Page } from './main';
import { PlayerCard } from '../ui/card';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
type Role = 'captain' | 'penalty' | 'freeKick' | 'cornerLeft' | 'cornerRight';
/** Rol → motorun gerçekten okuduğu özellikler (yeni sahte puan yok). */
const ROLES: Record<Role, { tr: string; en: string; attrs: string[] }> = {
  captain: { tr: 'Kaptan', en: 'Captain', attrs: ['leadership', 'composure'] }, penalty: { tr: 'Penaltıcı', en: 'Penalty taker', attrs: ['penalties', 'finishing'] },
  freeKick: { tr: 'Frikikçi', en: 'Free-kick taker', attrs: ['freeKick', 'shortPass'] }, cornerLeft: { tr: 'Sol korner', en: 'Left corner', attrs: ['crossing', 'shortPass'] }, cornerRight: { tr: 'Sağ korner', en: 'Right corner', attrs: ['crossing', 'shortPass'] },
};
const ATTR_TR: Record<string, string> = { leadership: 'Liderlik', composure: 'Soğukkanlılık', penalties: 'Penaltı', finishing: 'Bitiricilik', freeKick: 'Frikik', shortPass: 'Kısa pas', crossing: 'Orta' };
/** Takım Uzmanları: kaptan/penaltı/frikik/korner tek yerde; 1–3 öncelik sırası; motor `validSetPieces` ile uygun ilk oyuncuyu seçer. */
export function Specialists() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [role, setRole] = useState<Role>('captain');
  const xi = s.lineupIds.map((id) => s.players.find((p) => p.id === id)).filter(Boolean) as G.Save['players']; const R = ROLES[role];
  const score = (p: any) => R.attrs.reduce((a, k) => a + (Number(p.attrs?.[k]) || 0), 0) / R.attrs.length;
  const sorted = [...xi].sort((a, b) => score(b) - score(a)); const v = V34.v34(s); const prio: string[] = ((v as any).spPrio?.[role] as string[]) || []; const cur = (s.setPieces as any)?.[role] as string | undefined;
  const chain = [cur, ...prio].filter(Boolean) as string[];
  const setMain = (id: string) => mut((x: G.Save) => { x.setPieces = { ...(x.setPieces || {}), [role]: id }; });
  const addPrio = (id: string) => mut((x: G.Save) => { const vv: any = V34.v34(x); vv.spPrio ||= {}; const a: string[] = (vv.spPrio[role] ||= []); if (a.includes(id) || (x.setPieces as any)?.[role] === id) return; if (a.length >= 2) a.shift(); a.push(id); });
  const clear = () => mut((x: G.Save) => { const vv: any = V34.v34(x); if (vv.spPrio) vv.spPrio[role] = []; });
  const suggest = () => { const best = sorted.find((p) => !p.injury && !(p.suspension > 0)); if (!best) return notify(L('Uygun oyuncu yok', 'No eligible player')); setMain(best.id); notify(L(`Öneri uygulandı: ${best.name}`, `Applied: ${best.name}`)); };
  const rank = (id: string) => { const i = chain.indexOf(id); return i < 0 ? 0 : i + 1; };
  return <Page title={L('Takım Uzmanları', 'Team Specialists')} back>
    <div className="seg scroll">{(Object.keys(ROLES) as Role[]).map((k) => <button key={k} className={role === k ? 'on' : ''} onClick={() => setRole(k)}>{L(ROLES[k].tr, ROLES[k].en)}</button>)}</div>
    <div className="card sm"><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><span className="sp">{L('Sıra', 'Order')}: {chain.length ? chain.map((id, i) => `${i + 1}) ${s.players.find((p) => p.id === id)?.name || '—'}`).join('  ') : L('Atama yok — motor seçer', 'None — engine picks')}</span><button className="btn sm sec" onClick={suggest}>{L('TD önerisi', 'Coach pick')}</button><button className="btn sm sec" disabled={!prio.length} onClick={clear}>{L('Yedekleri temizle', 'Clear backups')}</button></div>
      <div className="mut" style={{ marginTop: 4 }}>{L('Seçilen oyuncu sahada değilse, sakatsa, cezalıysa ya da atılmışsa sıradaki uygun oyuncu görevi devralır; kimse uygun değilse maç motoru seçer.', 'If the pick is off, injured, suspended or sent off, the next eligible player takes over; if none, the engine picks.')}</div></div>
    <div className="tgrid">{sorted.map((p) => { const r = rank(p.id); return <div key={p.id} className="trow"><PlayerCard p={p} variant="mini" /><div className="mid"><div className="nm"><span>{p.name}</span></div><div className="meta">{p.position} · {R.attrs.map((k) => `${ATTR_TR[k] || k} ${Math.round(Number((p.attrs as any)[k]) || 0)}`).join(' · ')}</div>{(p.injury || p.suspension > 0) && <div className="sm" style={{ color: '#ff9d9d' }}>{p.injury ? L('Sakat', 'Injured') : L('Cezalı', 'Suspended')}</div>}</div>
        <div className="rt"><button className={`btn sm ${r === 1 ? '' : 'sec'}`} onClick={() => setMain(p.id)}>{r === 1 ? L('Birinci ✓', '1st ✓') : L('Birinci yap', 'Make 1st')}</button><button className="btn sm sec" onClick={() => addPrio(p.id)}>{r > 1 ? `${r}. ✓` : L('Yedek ekle', 'Add backup')}</button></div></div>; })}</div>
  </Page>;
}
