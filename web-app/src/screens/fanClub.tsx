import React, { useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as F from '../game/fanClub';
import * as S from '@fi/shared';
import { calRead, dateStr } from '../game/calendar';
import { Page } from './main';
import { Select } from '../ui/Select';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const money = (n: number) => `${Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')} Altın`;
const NAME: Record<F.EvKindF, [string, string, string, string]> = { meetup: ['Taraftar buluşması', 'Küçük maliyet • memnuniyet ve sadakat', 'Fan meetup', 'Small cost • satisfaction and loyalty'], choreo: ['Koreografi', 'Tribün deneyimi • yalnız iç saha maç gününde', 'Choreography', 'Stand experience • home match day only'], camp: ['Hazırlık kampı', 'Sezon öncesi kondisyon ve kimya', 'Training camp', 'Pre-season fitness and chemistry'] };
const ERR: Record<string, [string, string]> = { past: ['Geçmiş gün seçilemez', 'Cannot pick a past day'], max_planned: [`En fazla ${F.MAX_PLANNED} planlı etkinlik`, `At most ${F.MAX_PLANNED} planned events`], cooldown: ['Bu etkinlik için bekleme süresi var', 'This event is on cooldown'], busy: ['O gün başka etkinlik var', 'Another event that day'], need_home_match: ['Koreografi yalnız iç saha maç gününde', 'Choreo only on a home match day'], match_day: ['Maç veya kupa gününe denk gelemez', 'Cannot fall on a match or cup day'], preseason_only: ['Kamp yalnız sezon öncesi planlanır', 'Camp is pre-season only'], no_money: ['Yetersiz bakiye', 'Not enough money'], unknown: ['Bulunamadı', 'Not found'], heard: ['Bu talep zaten dinlendi', 'Already heard'] };
const REQ: Record<string, [string, string, string, string]> = { price: ['Bilet fiyatları yüksek, tribünler boş', 'Ticket prices too high, stands are empty', 'Bilet', 'Tickets'], stadium: ['Stadyum çok küçük kalıyor', 'The stadium is too small', 'Stadyum', 'Stadium'], youth: ['İlk 11\'de genç oyuncu görmek istiyoruz', 'We want a young player in the XI', 'Akademi', 'Academy'], results: ['Üst üste yenilgiler: taktik değişikliği bekliyoruz', 'Losing streak: we expect a tactical change', 'Taktik', 'Tactics'], sat: ['Memnuniyet düşük: bizimle buluşun', 'Satisfaction is low: meet us', 'Etkinlik', 'Events'], thanks: ['Takıma güveniyoruz, teşekkürler!', 'We trust the team, thank you!', 'Tamam', 'OK'] };

/** Taraftar dernekleri: etkinlik planı (maliyet, süre, bekleme), sonuç raporu, geri bildirim. */
export function FanClubScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), go = useStore((x) => x.go); const now = calRead(s).day; const f = F.fOf(s); const [pick, setPick] = useState<Record<string, number>>({});
  const err = (e?: string) => L(...(ERR[e || 'unknown'] || ['Hata', 'Error'])); const dl = (d: number) => dateStr(s, d, getLang() === 'tr' ? 'tr' : 'en');
  const homeD = s.fixtures.filter((x) => !x.played && x.home === G.MY_ID).map((x) => S.matchDay(x.round)).filter((d) => d >= now).slice(0, 6);
  const cands = (k: F.EvKindF) => k === 'choreo' ? homeD : Array.from({ length: 14 }, (_, i) => now + i + (k === 'camp' ? 0 : 1)).filter((d) => k !== 'camp' || d + F.DEFS.camp.days <= S.matchDay(1));
  const planned = f.list.filter((x) => x.state === 'planned'); const reps = F.reports(s); const reqs = F.requests(s);
  return <Page title={L('Taraftar dernekleri', 'Supporters clubs')} back>
    <div className="card sm">{L(`Etkinlikler maliyetlidir, bekleme süresi vardır ve maç gücünü değiştirmez. Sezon başına toplam memnuniyet kazancı en çok ${F.SAT_CAP} puan (şu an ${f.satGain}).`, `Events cost money, have cooldowns and do not change match strength. Seasonal satisfaction gain is capped at ${F.SAT_CAP} (now ${f.satGain}).`)}</div>
    {(Object.keys(F.DEFS) as F.EvKindF[]).map((k) => { const n = NAME[k]; const cd = F.cooldownLeft(s, k); const c = cands(k); const sel = pick[k] ?? c[0];
      return <div key={k} className="card"><div className="row" style={{ gap: 8 }}><b>{L(n[0], n[2])}</b><span className="sp" /><span className="chip">{money(F.costOf(s, k))}</span></div><div className="sm mut">{L(n[1], n[3])} • {F.DEFS[k].days} {L('gün', 'd')} • {L('bekleme', 'cooldown')} {F.DEFS[k].cooldown}{L('g', 'd')}</div>
        {cd > 0 && <div className="sm">{L(`Bekleme: ${cd} gün`, `Cooldown: ${cd} days`)}</div>}
        {c.length === 0 ? <div className="sm mut">{L('Uygun gün yok', 'No suitable day')}</div> : <div className="row2" style={{ gap: 6, marginTop: 6 }}><Select value={sel} onChange={(e) => setPick({ ...pick, [k]: Number(e.target.value) })} style={{ flex: 1, minHeight: 44 }} aria-label={L('Gün', 'Day')}>{c.map((d) => <option key={d} value={d}>{dl(d)}</option>)}</Select>
          <button className="btn sm" disabled={cd > 0} onClick={() => { const r = mut((x: G.Save) => F.plan(x, k, sel)); notify(r.ok ? L('Etkinlik planlandı', 'Event planned') : err(r.err)); }}>{L('Planla', 'Plan')}</button></div>}</div>; })}
    <div className="card"><b>{L('Planlananlar', 'Planned')}</b>{planned.length === 0 && <div className="sm mut">{L('Yok', 'None')}</div>}{planned.map((p) => <div key={p.id} className="row sm" style={{ marginTop: 4 }}><span>{L(NAME[p.kind][0], NAME[p.kind][2])} • {dl(p.day)}</span><span className="sp" /><button className="btn sec sm" onClick={() => mut((x: G.Save) => F.cancel(x, p.id))}>{L('İptal', 'Cancel')}</button></div>)}</div>
    <div className="card"><b>{L('Sonuç raporu', 'Result report')}</b>{reps.length === 0 && <div className="sm mut">{L('Henüz sonuç yok', 'No results yet')}</div>}{reps.map((p) => <div key={p.id} className="sm" style={{ marginTop: 4 }}>{L(NAME[p.kind][0], NAME[p.kind][2])} • {dl(p.day)}: {p.state === 'failed' ? L('yapılamadı (bakiye yetersiz)', 'failed (no money)') : L(`gider ${money(p.result!.paid)} • memnuniyet +${p.result!.sat}${p.result!.fitness ? ` • kondisyon +${p.result!.fitness}` : ''}${p.result!.chem ? ` • kimya +${p.result!.chem}` : ''}`, `cost ${money(p.result!.paid)} • satisfaction +${p.result!.sat}${p.result!.fitness ? ` • fitness +${p.result!.fitness}` : ''}${p.result!.chem ? ` • chemistry +${p.result!.chem}` : ''}`)}</div>)}</div>
    <div className="card"><b>{L('Geri bildirim', 'Feedback')}</b>{reqs.length === 0 && <div className="sm mut">{L('Şu an taraftar talebi yok.', 'No fan requests right now.')}</div>}{reqs.map((r) => { const q = REQ[r.key]; return <div key={r.key} className="row sm" style={{ marginTop: 6, gap: 6 }}><span className="sp">{L(q[0], q[1])}</span><button className="btn sec sm" onClick={() => go(r.go)}>{L(q[2], q[3])}</button><button className="btn sm" disabled={r.heard} onClick={() => { const x = mut((z: G.Save) => F.listen(z, r.key)); notify(x.ok ? L('Dinlendi', 'Heard') : err(x.err)); }}>{r.heard ? L('Dinlendi', 'Heard') : L('Dinle', 'Listen')}</button></div>; })}</div>
  </Page>;
}
