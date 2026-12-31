// V4.3.260 — "Maç Saatini Beklerken": resmî maç geri sayımının altındaki etkinlik kısayolları. Seçenekler kalan süreye ve oyuncunun durumuna göre sıralanır.
import React, { useEffect } from 'react';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as MD from '../game/matchday';
import * as AR from '../game/arena';
import * as Y from '../game/youthLeague';
import { getSess } from '../game/online';
import { useGate } from '../game/screenGate';
import { t } from '../i18n';
const L = AR.L; const LBL: Record<string, [string, string]> = { attack: ['Atak Arenasında Oyna', 'Play Attack Arena'], training: ['Taktiklerini Dene', 'Test Your Tactics'], battles: ['Günlük Menajer Senaryoları', 'Daily Manager Scenarios'], friendly: ['Arkadaşına Meydan Oku', 'Challenge a Friend'], youth: ['Altyapı Takımını Yönet', 'Manage Your Youth Team'], talent: ['Yetenek Avına Çık', 'Go Talent Hunting'] };
/** Sıra: davet varsa dostluk önde; süre kısaysa (4 dk altı) kısa etkinlikler önde; genç takım kurulamıyorsa yetenek avı, altyapıdan önce. */
export function waitOrder(o: { waitMs: number; net: boolean; enabled: boolean; invites: number; youth: number; cur: boolean }): AR.ArenaTab[] {
  const sc: Record<string, number> = { attack: 60, battles: 50, training: 40, friendly: 30, youth: 20, talent: 10 }; if (o.waitMs < 4 * 60_000) { sc.training = 80; sc.battles = 75; sc.attack = 5; } if (o.invites) sc.friendly = 90; if (o.cur) sc.attack = 100; if (o.youth < Y.MIN_YOUTH) { sc.talent = 25; sc.youth = 8; } if (!o.net || !o.enabled) for (const k of ['attack', 'battles', 'friendly']) sc[k] -= 200; return (Object.keys(sc) as AR.ArenaTab[]).filter((k) => sc[k] > -100).sort((a, b) => sc[b] - sc[a]);
}
export function WaitArena() {
  const s = useStore((x) => x.save) as G.Save, go = useStore((x) => x.go); const gate = useGate('arena'); const { st, tags } = AR.useArena(); useEffect(() => { if (!st) void AR.loadArena(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s || gate || G.seasonOver(s)) return null; const v = MD.view(s); if (v.ready || v.status === 'IN_PROGRESS') return null; const eta = v.status !== 'NONE' ? v.waitMs : G.nextMatchEta(s, Date.now())?.realMs ?? 0;
  const l = waitOrder({ waitMs: eta || 1e9, net: !!getSess(), enabled: st ? st.enabled : true, invites: st?.invites || 0, youth: Y.youths(s).length, cur: !!st?.cur });
  return <section className="wa" aria-label={L('Maç saatini beklerken', 'While you wait')}><h3>{L('Maç Saatini Beklerken', 'While You Wait')}</h3><div>{l.map((k) => <button key={k} onClick={() => go('arena' as any, { tab: k })}><img src={AR.LOGO[k]} alt="" data-logo={k} />{AR.isNew(tags, k) && <em className="aro-new">{t('arena.new')}</em>}{k === 'friendly' && (st?.invites || 0) > 0 && <i className="nbadge">{st.invites}</i>}<span>{L(LBL[k][0], LBL[k][1])}</span></button>)}</div></section>;
}
