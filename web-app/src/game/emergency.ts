import type { Save } from './state';
import * as G from './state';
import * as K from './contracts';
import * as F from './fdk';
import * as WR from './wageReq';
import * as IC from './injuryCase';
import * as TD from './autoTd';
import * as C from './club';

/** 37: Acil Yönetim Merkezi. Yalnız işlem gerektirenler; kategori filtresi, son tarih (hafta) ve otomatik ekibin aldığı karar. Veriler gerçek kayıtlardan. */
export type EKind = 'injury' | 'fdk' | 'contract' | 'squad' | 'wage' | 'budget';
export interface EItem { id: string; kind: EKind; title: string; detail: string; due?: number; go: string; auto?: string }
const lastAuto = (s: Save, kinds: string[]) => { const l = TD.tdRead(s).log.find((x) => kinds.includes(x.kind)); return l ? `${l.kind}${l.text ? `: ${l.text}` : ''}` : undefined; };
export function items(s: Save): EItem[] {
  const out: EItem[] = []; const fx = G.myFixture(s);
  for (const p of s.players.filter((x) => x.injury && s.lineupIds.includes(x.id))) { const c = IC.caseOf(s, p); out.push({ id: `inj:${p.id}`, kind: 'injury', title: `${p.name}: ${p.injury!.matchesLeft} maç`, detail: c?.planEligible ? 'Yoğun tedavi uygun' : 'Kadro dışı bırakılmalı', go: 'health', auto: lastAuto(s, ['lineup']) }); }
  for (const c of F.fdkOf(s).cases.filter((x) => x.status === 'referred' || (x.status === 'decided' && !x.appealed && !x.executed))) out.push({ id: `fdk:${c.id}`, kind: 'fdk', title: `FDK ${c.no}${c.playerName ? ` — ${c.playerName}` : ''}`, detail: c.status === 'referred' ? 'Savunma bekliyor' : 'İtiraz süresi açık', due: c.status === 'referred' ? c.defenseDue : c.appealDue, go: 'fdk' });
  for (const p of K.expiring(s).slice(0, 8)) out.push({ id: `con:${p.id}`, kind: 'contract', title: `${p.name}: sözleşme ${K.statusOf(s, p)}`, detail: `${K.daysLeft(s, p)} gün kaldı`, go: 'contracts' });
  const avail = s.players.filter((p) => !p.injury && p.suspension <= 0).length; if (avail < 14 || s.lineupIds.length < 11) out.push({ id: 'squad:thin', kind: 'squad', title: `Kritik kadro: ${avail} uygun oyuncu`, detail: 'İlk 11 / yedek eksik olabilir', due: fx?.round, go: 'team', auto: lastAuto(s, ['lineup', 'critical']) });
  for (const r of WR.wOf(s).reqs.filter((x) => x.status === 'open')) out.push({ id: `wage:${r.id}`, kind: 'wage', title: `Maaş talebi: ${s.players.find((p) => p.id === r.pid)?.name ?? ''}`, detail: `${r.cur} → ${r.ask}`, due: r.deadline > 900 ? undefined : r.deadline, go: 'wageReq', auto: 'Otomatik ekip kabul etmez' });
  const e = C.ensureEco(s); if (s.money < 0 || (e.crisis || 0) >= 3) out.push({ id: 'budget', kind: 'budget', title: s.money < 0 ? 'Bakiye negatif' : `Mali kriz evresi ${e.crisis}`, detail: 'Gider azaltın ya da gelir artırın', go: 'finance' });
  return out.sort((a, b) => (a.due ?? 999) - (b.due ?? 999));
}
export const filterBy = (list: EItem[], k: EKind | 'all') => (k === 'all' ? list : list.filter((x) => x.kind === k));
