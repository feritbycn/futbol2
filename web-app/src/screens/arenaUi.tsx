// V4.3.260 — Arena ortak parçaları: logo, canlı arama penceresi, boş/hesap durumları, ana takıma uygulama.
import React, { useEffect, useRef, useState } from 'react';
import * as S from '@fi/shared';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as MD from '../game/matchday';
import * as TX from '../game/tactics';
import * as AR from '../game/arena';
import { api, getSess } from '../game/online';
import { askConfirm } from '../ui/confirmBox';
import { Modal, Crest, Emblem } from '../ui/common';
import { t } from '../i18n';

const L = AR.L;
/** Özgün logo: oran korunur, renk/arka plan eklenmez. */
export const ALogo = ({ k, size, cls = '' }: { k: 'arena' | AR.ArenaTab; size?: number; cls?: string }) => <img src={AR.LOGO[k]} alt="" className={`aro-logo ${cls}`} data-logo={k} draggable={false} {...(size ? { width: size, height: size, style: { width: size, height: size } } : {})} />;
export const TeamLogo = ({ x, size }: { x: { ai?: boolean; logo?: string; cr?: any }; size: number }) => (x.ai || x.logo ? <Crest id={`ai:${x.logo}`} size={size} /> : x.cr ? <Emblem club={x.cr} size={size} /> : <Crest id={undefined as any} size={size} />);
export const Empty = ({ children }: { children: React.ReactNode }) => <div className="aro-empty">{children}</div>;
export function NeedNet() { const go = useStore((x) => x.go); return <Empty><b>{L('Bu mod için çevrimiçi hesap gerekir', 'An online account is required')}</b><p>{L('Dereceli maçlar ve sonuçlar sunucuda oynanır. Taktik Antrenmanı ve Altyapı Ligi hesapsız da açıktır.', 'Ranked matches run on the server. Tactical Training and Youth League work without an account.')}</p><button className="btn" onClick={() => go('settings')}>{L('Hesabım', 'My account')}</button></Empty>; }
/** Antrenman kadrosunu/taktiğini kullanıcının onayıyla ana takıma uygular. Resmî kadro kilitliyse veya oyuncu müsait değilse kullanıcıya söylenir. */
export async function applyLab(l: { formationId: string; lineupIds: string[]; tactics: S.Tactics }): Promise<void> {
  const st = useStore.getState(); const s = st.save as G.Save; if (MD.isLocked(s)) return st.notify(L('Resmî maç kadron kilitli; maçtan sonra uygulayabilirsin.', 'Your official lineup is locked; apply after the match.')); const lock = !TX.isUnlocked(s, l.formationId); const by = new Map(s.players.map((p) => [p.id, p])); const all = l.lineupIds.length === 11 && l.lineupIds.every((i) => { const p = by.get(i); return !!p && S.isAvailable(p); });
  if (!(await askConfirm(lock ? L(`${l.formationId} dizilişi henüz açık değil. Yalnız taktik ayarları ana takıma uygulansın mı?`, `${l.formationId} is still locked. Apply only the tactics to your main team?`) : !l.lineupIds.length ? L('Bu deneyin dizilişi ve taktiği ana takımına uygulansın mı? Mevcut kadron korunur.', 'Apply this test\'s shape and tactics to your main team? Your current XI is kept.') : all ? L('Bu diziliş, ilk 11 ve taktik ana takımına uygulansın mı?', 'Apply this shape, XI and tactics to your main team?') : L('Denediğin 11’de oynayamayacak futbolcu var. Diziliş ve taktik uygulansın, mevcut kadron korunsun mu?', 'Some tested players are unavailable. Apply the shape and tactics and keep your current XI?')))) return;
  const r = st.mutate((x: G.Save) => { if (!lock) { if (all) { x.formationId = l.formationId; x.lineupIds = [...l.lineupIds]; x.benchIds = [...new Set([...x.benchIds, ...s.lineupIds])].filter((b) => !x.lineupIds.includes(b)).slice(0, Math.max(7, s.benchIds.length)); } else TX.applyFormation(x, l.formationId); } x.tactics = { ...x.tactics, ...l.tactics }; return true; }); st.notify(r ? L('Ana takımına uygulandı.', 'Applied to your main team.') : L('Uygulanamadı.', 'Could not apply.'));
}
/** Rakip arama: önce gerçek oyuncu; süre dolunca yapay zekâ (açıkça yazılır). İstenildiği an vazgeçilir. */
export function SearchBox({ mode, onClose }: { mode: 'ranked' | 'friendly'; onClose: () => void }) {
  const [d, setD] = useState<any>(null), [err, setErr] = useState(''); const live = useRef(true); const st = AR.useArena((x) => x.st);
  useEffect(() => { live.current = true; let tm: any; const on = (r: any) => { if (!live.current) return; if (r.ok && r.data?.match) { live.current = false; onClose(); AR.openNet(r.data.match); return; } if (!r.ok && r.status !== 0) { setErr(r.data?.error || 'network'); return; } if (r.ok) setD(r.data); tm = setTimeout(() => void api<any>('GET', '/api/arena/q', undefined, undefined, { timeoutMs: 8000 }).then((x) => { if (x.ok && x.data?.idle) return start(); on(x); }), 1500); }; const start = () => void api<any>('POST', '/api/arena/q/join', { mode }, undefined, { timeoutMs: 8000 }).then(on); void AR.ready().then((e) => { if (!live.current) return; if (e) setErr(e); else start(); }); return () => { clearTimeout(tm); if (live.current) { live.current = false; void api('POST', '/api/arena/q/leave', {}); } }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Modal onClose={onClose}><div className="aro-find" data-testid="arena-search"><ALogo k={mode === 'ranked' ? 'attack' : 'friendly'} cls="spin" /><h3>{err ? L('Eşleştirme başlatılamadı', 'Matchmaking failed') : L('Rakip aranıyor…', 'Finding an opponent…')}</h3>
    {err ? <p>{AR.errText(err)}</p> : <><p>{L('Gücüne yakın gerçek oyuncular aranıyor.', 'Looking for real players near your strength.')}</p><div className="arm-chips"><span>{L('Takım gücün', 'Your power')} <b>{d?.power ?? '…'}</b></span><span>{L('Kabul edilen fark', 'Accepted gap')} <b>±{d?.range ?? '…'}</b></span><span>{L('En geç', 'At most')} <b>{d ? Math.ceil(d.left / 1000) : st?.searchSec ?? '…'} {L('sn', 's')}</b></span></div><small className="mut">{L('Uygun oyuncu bulunamazsa rakibin yapay zekâ takımı olur; bu, rakip bilgilerinde yazar.', 'If no one is found, your opponent will be an AI team; this is shown in the opponent info.')}</small></>}
    <button className="btn sec full" onClick={onClose}>{err ? t('common.close') : L('Aramayı Bırak', 'Stop searching')}</button></div></Modal>;
}
/** Sunucuda maç başlatan düğmeler için ortak akış. */
export async function startNet(path: string, body: any, notify: (m: string) => void): Promise<boolean> { if (!getSess()) { notify(L('Çevrimiçi hesap gerekli.', 'Online account required.')); return false; } const e = await AR.ready(); if (e) { notify(AR.errText(e)); return false; } const r = await api<any>('POST', path, body, undefined, { timeoutMs: 12_000 }); if (r.ok && r.data?.match) { AR.openNet(r.data.match); return true; } notify(AR.errText(r.status === 0 ? 'network' : r.data?.error)); return false; }
