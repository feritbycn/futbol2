import React from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as T from '../game/autoTd';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const PL: Record<T.PermKey, [string, string]> = { lineup: ['İlk 11 ve yedekler', 'XI and bench'], tactics: ['Taktik', 'Tactics'], subs: ['Değişiklikler', 'Substitutions'], fitness: ['Form / kondisyon', 'Form / fitness'], rotation: ['Rotasyon', 'Rotation'], training: ['Antrenman / dinlenme', 'Training / rest'], captain: ['Kaptan', 'Captain'], penalty: ['Penaltıcı', 'Penalty taker'], youth: ['Genç oyuncuya şans', 'Chance for youth'], cupRotation: ['Kupa rotasyonu', 'Cup rotation'], opponent: ['Rakibe göre strateji', 'Opponent strategy'] };
const MODES: [Exclude<T.TdMode, 'off'>, string, string][] = [['match', 'Sadece bu maç', 'This match only'], ['until_back', 'Ben dönene / kontrolü geri alana kadar', 'Until I take control back'], ['season', 'Sezon sonuna kadar', 'Until season end']];
/** 03/04: otomatik teknik ekip — mod seçimi, yetkiler, durum kartı, kontrolü geri al. */
export function AutoTD() {
  const s = useStore((x) => x.save)!, mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const t = T.tdRead(s); const total = s.fixtures.filter((f) => f.home === G.MY_ID || f.away === G.MY_ID).length; const nm = G.myFixture(s); const lang = getLang();
  return <Page title={L('Otomatik Teknik Ekip', 'Auto Technical Staff')} back>
    <div className="card" style={{ borderColor: t.mode !== 'off' ? 'var(--ok,#22c55e)' : undefined }}>
      <b>{t.mode === 'off' ? L('Kontrol sende', 'You are in control') : L('Teknik ekip yönetiyor', 'Staff is managing')}</b>
      {t.mode !== 'off' && <><div className="sm mut">{MODES.find((m) => m[0] === t.mode)![lang === 'tr' ? 1 : 2]}</div>
        <div className="sm">{L('Oynanan', 'Played')}: {t.played} • {L('Kalan', 'Left')}: {Math.max(0, total - (s.round - 1))} • G{t.w} B{t.d} M{t.l} • {L('Lig sırası', 'Rank')}: {G.myRank(s)}</div>
        {t.last && <div className="sm">{L('Son skor', 'Last score')}: {t.last.hg}–{t.last.ag}</div>}
        {nm && <div className="sm mut">{L('Sıradaki', 'Next')}: {nm.home === G.MY_ID ? nm.away : nm.home}</div>}
        <button className="btn full" style={{ minHeight: 48, marginTop: 8 }} onClick={() => { mut((x: G.Save) => { T.stop(x, 'user'); }); notify(L('Kontrolü geri aldın', 'You took control back')); }}>{L('Kontrolü geri al', 'Take control back')}</button></>}
      {t.awaitingNewSeason && <div className="sm" style={{ marginTop: 6 }}>{L('Sezon bitti. Yeni sezon senin onayınla başlar.', 'Season over. The new season starts only with your approval.')}</div>}
    </div>
    {t.mode === 'off' && !G.seasonOver(s) && MODES.map(([m, tr, en]) => <button key={m} className="btn full sec" style={{ minHeight: 48, marginBottom: 6 }} onClick={() => { const r = mut((x: G.Save) => T.start(x, m, G.myFixture(x)?.id)) as any; notify(L('Teknik ekip devraldı', 'Staff took over')); void r; }}>{lang === 'tr' ? tr : en}</button>)}
    <div className="card sm mut">{L('Teknik ekip satın alma, oyuncu satışı, kredi, paket açma, altın/elmas/gerçek para harcaması, büyük yatırım ve klan kasasından harcama yapamaz. Reklam izleyemez. Sağlık ve maç kurallarını geçersiz kılamaz. Galibiyet garantisi yoktur. Uygulamayı kapatmak modu iptal etmez.', 'Staff cannot buy, sell, borrow, open packs, spend gold/diamonds/real money, make big investments or use the clan treasury. It cannot watch ads or override health and match rules. No win guarantee. Closing the app does not cancel the mode.')}</div>
    <h4>{L('Yetkiler', 'Permissions')}</h4>
    <div className="card"><b>{L('Maç aralığı (uygulama açıkken)', 'Match interval (app open)')}</b><div className="seg">{([5, 10] as const).map((m) => <button key={m} className={(t.openMin || 5) === m ? 'on' : ''} onClick={() => mut((x: G.Save) => { T.setOpenMin(x, m); })}>{m} {L('dk', 'min')}</button>)}</div><div className="sm mut">{L('Uygulama kapalı/arka plandayken 3 saatte bir; hızlandırma yok.', 'Every 3 hours while closed/in background; no speed-up.')}</div></div>
    {T.PERM_KEYS.map((k) => <div className="card row" key={k} style={{ gap: 10, alignItems: 'center' }}><div className="sp">{PL[k][lang === 'tr' ? 0 : 1]}</div><button className={`btn sm ${t.perms[k] ? '' : 'sec'}`} style={{ minHeight: 44, minWidth: 72 }} aria-pressed={t.perms[k]} onClick={() => mut((x: G.Save) => { T.setPerm(x, k, !T.tdRead(x).perms[k]); })}>{t.perms[k] ? L('Açık', 'On') : L('Kapalı', 'Off')}</button></div>)}
    <h4>{L('Kararlar', 'Decisions')}</h4>
    {t.log.length === 0 && <div className="card sm mut">{L('Henüz karar yok.', 'No decisions yet.')}</div>}
    {t.log.slice(0, 20).map((e, i) => <div className="card sm" key={i} style={e.critical ? { borderColor: '#ef4444' } : undefined}>{e.kind} • {e.text}</div>)}
  </Page>;
}
