import { useState } from 'react';
import * as G from '../game/state';
import * as E from '../game/emergency';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const KN: Record<E.EKind | 'all', [string, string]> = { all: ['Tümü', 'All'], injury: ['Sakatlık', 'Injury'], fdk: ['FDK', 'FDK'], contract: ['Sözleşme', 'Contract'], squad: ['Kadro', 'Squad'], wage: ['Maaş/Prim', 'Wage/Bonus'], budget: ['Bütçe', 'Budget'] };
export function EmergencyScreen() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go); const [k, setK] = useState<E.EKind | 'all'>('all'); const list = E.filterBy(E.items(s), k);
  return <Page title={L('Acil Yönetim Merkezi', 'Emergency Center')} back>
    <div className="row2" style={{ flexWrap: 'wrap', gap: 6 }}>{(Object.keys(KN) as (E.EKind | 'all')[]).map((x) => <button key={x} className={`btn sm ${k === x ? '' : 'sec'}`} onClick={() => setK(x)}>{L(...KN[x])}</button>)}</div>
    {!list.length && <div className="card muted">{L('İşlem gerektiren acil durum yok.', 'Nothing needs action.')}</div>}
    {list.map((i) => <button key={i.id} className="card" style={{ width: '100%', textAlign: 'start' }} onClick={() => go(i.go)}><b>{i.title}</b><div className="sm mut">{i.detail}{i.due ? ` · ${L('Son', 'Due')}: ${i.due}. ${L('hafta', 'round')}` : ''}</div>{i.auto && <div className="sm" style={{ color: 'var(--gold)' }}>{L('Otomatik ekip', 'Auto staff')}: {i.auto}</div>}</button>)}
  </Page>;
}
