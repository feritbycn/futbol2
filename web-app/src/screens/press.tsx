// 31/64 basın toplantısı ve yönetim kararları: gerçek durumdan soru, söz + son tarih takibi, tek sonuç, bilet indirimi/genç oyuncu/teknik ekip/istifa çağrısı.
import React from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import * as G from '../game/state';
import * as P from '../game/press';
import { calRead, dateStr } from '../game/calendar';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const QTEXT = (q: P.PressQ) => ({
  striker: L('Muhabir: Son maçlarda az gol atıyorsunuz. Yeni golcü transferi olacak mı?', 'Reporter: You are scoring few goals. Will there be a new striker?'),
  youth: L(`Muhabir: ${q.targetName} neden oynamıyor? Genç oyuncuya şans verecek misiniz?`, `Reporter: Why is ${q.targetName} not playing? Will you give the youngster a chance?`),
  discount: L('Taraftar tribünlerin boş kalmasından şikâyetçi. Bilet fiyatlarında indirim yapılacak mı?', 'Fans complain about empty stands. Will ticket prices be cut?'),
  staff: L('Teknik ekip yetersiz görünüyor. Yeni isimler gelecek mi?', 'The staff looks thin. Will new names arrive?'),
  resign: L('Art arda yenilgiler sonrası taraftar istifa çağırıyor. Ne diyorsunuz?', 'After consecutive defeats, fans call for your resignation. What do you say?'),
}[q.kind]);
const OTEXT: Record<string, [string, string]> = {
  'striker:promise': ['Evet, 21 gün içinde golcü alacağız (SÖZ)', 'Yes, we will sign a striker within 21 days (PROMISE)'], 'striker:deny': ['Mevcut kadroya güveniyoruz', 'We trust the current squad'], 'striker:deflect': ['Pazarı izliyoruz, söz yok', 'We watch the market, no promise'],
  'youth:promise': ['En az 3 maçta ilk 11 şansı vereceğim, 28 gün (SÖZ)', 'I will start him in 3 matches within 28 days (PROMISE)'], 'youth:refuse': ['Henüz hazır değil', 'He is not ready yet'],
  'discount:d10': ['Bilet %10 indirim (3 ev maçı)', 'Tickets 10% off (3 home matches)'], 'discount:d20': ['Bilet %20 indirim (3 ev maçı)', 'Tickets 20% off (3 home matches)'], 'discount:no': ['Fiyatlar kalacak', 'Prices stay'],
  'staff:promise': ['21 gün içinde yeni teknik ekip üyesi alacağız (SÖZ)', 'We will hire a staff member within 21 days (PROMISE)'], 'staff:no': ['Bütçe şimdilik yok', 'No budget for now'],
  'resign:defend': ['Takımımın arkasındayım, savunma yapıyorum', 'I stand by my team'], 'resign:accept': ['Sorumluluk benim, hatalarımı kabul ediyorum', 'The responsibility is mine'], 'resign:fight': ['Hesap sormayın, çalışıp toparlayacağız', 'Judge us by the work ahead'],
};
const PNAME: Record<string, [string, string]> = { signStriker: ['Yeni golcü transferi', 'Sign a new striker'], startYouth: ['Genç oyuncuya ilk 11 şansı', 'Start the young player'], hireStaff: ['Teknik ekibe yeni isim', 'Hire a staff member'] };
const SPEECH_TR: Record<string, [string, string]> = { motivate: ['Motive et', 'Motivate'], calm: ['Sakinleştir', 'Calm'], fight: ['Mücadele çağrısı', 'Fight call'], praise: ['Öv', 'Praise'] };
export function PressScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const st = P.pressOf(s); const q = P.openQuestion(s); const day = calRead(s).day;
  const answer = (id: string) => { const r = mut((x) => P.answer(x as G.Save, q!.id, id)); notify(r.ok ? L('Yanıt verildi', 'Answered') : r.err || 'err'); };
  const speak = (id: (typeof P.SPEECHES)[number]) => { const r = mut((x) => P.speech(x as G.Save, id)); notify(r.ok ? (r.gained ? L(`Moral +${r.gained}`, `Morale +${r.gained}`) : L('Moral tavanı doldu: etki yok', 'Morale cap reached: no effect')) : L(`${P.SPEECH_COOLDOWN} turda bir konuşma yapılabilir`, `One speech every ${P.SPEECH_COOLDOWN} rounds`)); };
  const eco = (s as any).eco; const trust = eco?.trust || {};
  return <Page title={L('Basın ve yönetim', 'Press and board')} back>
    <div className="card"><b>{L('Basın toplantısı', 'Press conference')}</b>{q ? <><p className="sm" style={{ margin: '6px 0' }}>{QTEXT(q)}</p><div className="col" style={{ gap: 6 }}>{P.OPTIONS[q.kind].map((o) => <button key={o.id} className="btn sec" style={{ minHeight: 44 }} onClick={() => answer(o.id)}><span style={{ display: 'block' }}>{L(...OTEXT[`${q.kind}:${o.id}`])}</span><small className="mut" style={{ display: 'block' }}>{L(...(P.EFFECT_TEXT[`${q.kind}:${o.id}`] || ['', '']))}</small></button>)}</div><div className="sm mut" style={{ marginTop: 6 }}>{L(`Soru ${P.EXPIRE_ROUNDS} tur içinde yanıtlanmazsa düşer.`, `The question lapses after ${P.EXPIRE_ROUNDS} rounds.`)}</div></> : <div className="sm mut">{L('Şu an bekleyen soru yok: sorular maç sonuçları, kadro, bilet doluluğu ve teknik ekibe göre gelir.', 'No pending question: questions arise from results, squad, attendance and staff.')}</div>}</div>
    <div className="card"><b>{L('Verilen sözler', 'Promises')}</b>{st.promises.length === 0 && <div className="sm mut">{L('Henüz söz verilmedi.', 'No promises yet.')}</div>}{[...st.promises].reverse().map((p) => <div key={p.id} className="row2 sm" style={{ margin: '4px 0' }}><span>{L(...PNAME[p.kind])} • {L('Son tarih', 'Deadline')}: {dateStr(s, p.deadlineDay)}{p.status === 'open' ? ` • ${L('kalan gün', 'days left')}: ${Math.max(0, p.deadlineDay - day)}` : ''}</span><span className="sp" /><span style={{ color: p.status === 'kept' ? '#22c55e' : p.status === 'broken' ? '#ef4444' : undefined }}>{p.status === 'open' ? L('Açık', 'Open') : p.status === 'kept' ? L('Tutuldu', 'Kept') : L('Tutulmadı', 'Broken')}</span></div>)}</div>
    <div className="card"><b>{L('Güven göstergeleri', 'Trust gauges')}</b><div className="sm">{L('Yönetim', 'Board')}: {Math.round(trust.board ?? 0)} • {L('Teknik adam', 'Coach')}: {Math.round(trust.coach ?? 0)} • {L('Transfer', 'Transfer')}: {Math.round(trust.transfer ?? 0)} • {L('Bilet', 'Ticket')}: {Math.round(trust.ticket ?? 0)}</div></div>
    <div className="card"><b>{L('Soyunma odası konuşması', 'Dressing-room talk')}</b><div className="grid2">{P.SPEECHES.map((k) => <button key={k} className="btn sec sm" style={{ minHeight: 44 }} onClick={() => speak(k)}>{L(...SPEECH_TR[k])}</button>)}</div><div className="sm mut">{L(`${P.SPEECH_COOLDOWN} turda bir; moral kazancı ${P.MORALE_CAP_4R} puanla sınırlı.`, `Once per ${P.SPEECH_COOLDOWN} rounds; morale gain capped at ${P.MORALE_CAP_4R}.`)}</div></div>
    <div className="card"><b>{L('Karar geçmişi', 'Decision history')}</b>{st.qs.filter((x) => x.status !== 'open').slice(0, 8).map((x) => <div key={x.id} className="sm" style={{ margin: '3px 0' }}>{L('Sezon', 'Season')} {x.season} • {QTEXT(x).slice(0, 60)}… → {x.pick ? L(...OTEXT[`${x.kind}:${x.pick}`]) : L('Yanıtsız (düştü)', 'Unanswered (lapsed)')}</div>)}</div>
  </Page>;
}

/** Bildirim panelinde ve basın ekranında: açık sorunun seçenekleri ve gerçek etkileri. */
export function PressEffects() {
  const s = useStore((x) => x.save as G.Save); const q = P.openQuestion(s); if (!q) return null;
  return <div className="card" style={{ marginTop: 8 }}><b>{L('Ne söylersen ne olur?', 'What happens if you say…')}</b>{P.OPTIONS[q.kind].map((o) => { const k = `${q.kind}:${o.id}`; return <div key={k} className="sm" style={{ margin: '6px 0' }}><b>{L(...(OTEXT[k] || ['', '']))}</b><div className="mut">{L(...(P.EFFECT_TEXT[k] || ['', '']))}</div></div>; })}<div className="sm mut">{L('Takım morali kazancı 4 turda en fazla +6 ile sınırlıdır.', 'Team morale gain is capped at +6 per 4 rounds.')}</div></div>;
}
