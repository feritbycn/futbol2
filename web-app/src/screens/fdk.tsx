import React, { useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as F from '../game/fdk';
import { serverUrl, getSess } from '../game/online';
import { dateStr } from '../game/calendar';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const STATUS: Record<F.FdkStatus, [string, string]> = { referred: ['Sevk edildi', 'Referred'], decided: ['Karar verildi (itiraz süresi)', 'Decided (appeal window)'], final: ['Kesinleşti / infaz edildi', 'Final / executed'], archived: ['Arşiv', 'Archived'] };
/** 25–27: FDK dosyaları: sevk, savunma, karar sürümleri, itiraz, resmî haber akışı ve PDF görüntüleme/indirme. */
export function FdkScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const st = F.fdkOf(s); const [txt, setTxt] = useState<Record<string, string>>({}); const lang = getLang() === 'tr' ? 'tr' : 'en'; const today = (s as any).cal?.day ?? 0;
  const pdf = async (c: F.FdkCase, download: boolean) => {
    const v = F.lastVersion(c); if (!v) return notify(L('Karar henüz yok', 'No decision yet')); if (!getSess()) return notify(L('PDF için çevrimiçi hesap gerekir', 'PDF needs an online account'));
    const body = { no: c.no, version: v.v, date: dateStr(s, v.day, lang), org: c.comp === 'league' ? L('Lig', 'League') : c.comp === 'cup' ? L('Kupa', 'Cup') : L('Klan', 'Clan'), subject: c.playerName || L('Teknik ekip / kulüp', 'Staff / club'), cls: S.FDK_NAME[c.cls][lang === 'tr' ? 0 : 1], reason: `${c.incident} (${v.reason})`, sanction: `${v.matches} ${L('maç', 'match')}`, mode: v.mode, appealUntil: dateStr(s, c.appealDue, lang), lang };
    try { const r = await fetch(serverUrl() + '/api/fdk/pdf', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${getSess()!.token}` }, body: JSON.stringify(body) }); if (!r.ok) throw new Error('x'); const url = URL.createObjectURL(await r.blob()); if (download) { const a = document.createElement('a'); a.href = url; a.download = `${c.no}-v${v.v}.pdf`; a.click(); } else window.open(url, '_blank'); } catch { notify(L('PDF oluşturulamadı', 'PDF failed')); }
  };
  return <Page title={L('Futbol Disiplin Kurulu', 'Disciplinary Board')} back>
    <div className="card sm mut">{L('Kurgusal federasyonun kurumudur; gerçek kurumla ilgisi yoktur. Olaylar nadirdir ve maç gerginliğiyle ilişkilidir. Aynı olay iki kez cezalandırılmaz: karar mevcut cezaya "ek" mi "toplam" mı olduğunu belirtir. Ücretsiz bir itiraz hakkın var; sonuç garanti değildir.', 'Fictional federation body with no connection to real institutions. Incidents are rare and tied to match tension. One incident is never punished twice: a decision states whether it is "additional" or a "total". You get one free appeal; no outcome is guaranteed.')}{st.coachBan > 0 && <div style={{ marginTop: 6 }}><b>{L(`Teknik direktör kulübeden men: ${st.coachBan} maç (yardımcı görev alır)`, `Coach touchline ban: ${st.coachBan} match(es) (assistant takes charge)`)}</b></div>}</div>
    {st.cases.length === 0 && <div className="card center mut">{L('Sevk edilmiş dosya yok.', 'No referred cases.')}</div>}
    {st.cases.map((c) => { const v = F.lastVersion(c); const sev = S.FDK_RANGE[c.cls].severe; return <div className="card" key={c.id}>
      <div className="row"><b className="sp">{c.no} • {S.FDK_NAME[c.cls][lang === 'tr' ? 0 : 1]}</b><span className="sm">{STATUS[c.status][lang === 'tr' ? 0 : 1]}</span></div>
      <div className="sm mut">{c.playerName || L('Kulüp/teknik ekip', 'Club/staff')} • {L('Sevk', 'Referred')}: {dateStr(s, c.referredDay, lang)} • {L('Savunma son', 'Defense by')}: {dateStr(s, c.defenseDue, lang)} • {L('İtiraz son', 'Appeal by')}: {dateStr(s, c.appealDue, lang)}</div>
      {c.versions.map((x) => <div key={x.v} className="sm">v{x.v} • {dateStr(s, x.day, lang)} • <b>{x.matches} {L('maç', 'match')}</b> ({x.mode === 'total' ? L('toplam', 'total') : L('ek', 'additional')}){x.outcome ? ` • ${x.outcome}` : ''}</div>)}
      {c.status === 'referred' && today <= c.defenseDue && <div style={{ marginTop: 6 }}><textarea className="inp" style={{ width: '100%', minHeight: 60 }} maxLength={400} placeholder={L('Savunma (isteğe bağlı)', 'Defense (optional)')} value={txt[c.id] ?? c.defense ?? ''} onChange={(e) => setTxt({ ...txt, [c.id]: e.target.value })} /><button className="btn sm" style={{ minHeight: 44 }} onClick={() => { const r = mut((x: G.Save) => F.submitDefense(x, c.id, txt[c.id] || '')) as any; notify(r.ok ? L('Savunma kaydedildi', 'Defense saved') : String(r.err)); }}>{L('Savunmayı gönder', 'Submit defense')}</button></div>}
      {c.status === 'decided' && !c.appealed && today <= c.appealDue && <button className="btn sm" style={{ minHeight: 44, marginTop: 6 }} onClick={() => { const r = mut((x: G.Save) => F.appeal(x, c.id)) as any; notify(r.ok ? `${L('İtiraz sonucu', 'Appeal result')}: ${r.outcome}` : String(r.err)); }}>{L('Ücretsiz itiraz et', 'Free appeal')}</button>}
      {c.status === 'decided' && !c.appealed && <div className="sm mut">{sev ? L('Ağır olay: ceza reklam/elmasla kaldırılamaz.', 'Severe incident: cannot be removed with ads/diamonds.') : L('Ağır olmayan: uygun reklamla 1 maç indirim Disiplin Merkezi’nde.', 'Non-severe: 1 match off via ad in the Discipline Center.')}</div>}
      {v && <div className="row" style={{ gap: 6, marginTop: 6 }}><button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => pdf(c, false)}>{L('PDF görüntüle', 'View PDF')}</button><button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => pdf(c, true)}>{L('PDF indir', 'Download PDF')}</button></div>}
    </div>; })}
  </Page>;
}
