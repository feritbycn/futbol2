import React, { useState } from 'react';
import { useStore } from '../game/store';
import * as MS from '../game/matchservice';
import * as G from '../game/state';
import { getLang } from '../i18n';
import { surname, reasonText } from '../game/subFeed';
import type { MToast } from '../game/matchToasts';
import { asset, Emblem } from './common';

const Arrow = ({ up }: { up: boolean }) => <svg className={`sb-ar ${up ? 'up' : 'dn'}`} width="14" height="14" viewBox="0 0 24 24" aria-hidden><path d={up ? 'M12 19V6m0 0-6 6m6-6 6 6' : 'M12 5v13m0 0-6-6m6 6 6-6'} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const Photo = ({ portrait }: { portrait?: string }) => { const [bad, setBad] = useState(false); return <span className="sb-ph">{portrait && !bad ? <img src={asset(`player-portraits/${portrait}.webp`)} alt="" decoding="async" onError={() => setBad(true)} /> : <svg viewBox="0 0 40 40" aria-hidden><circle cx="20" cy="15" r="7" fill="#5d7bc0" /><path d="M6 38c1-9 7-13 14-13s13 4 14 13z" fill="#5d7bc0" /></svg>}</span>; };

/** Oyuncu değişikliği kartı: ortak maç bildirim kuyruğunun (MatchToast) içinde, skor şeridinin altında gösterilir; sabit boyut, yalnız transform/opacity animasyonu. Süre/kuyruk/tekrar önleme matchToasts'ta. */
export function SubCard({ t, out }: { t: MToast; out: boolean }) {
  const s = useStore((x) => x.save); const it = t.sub; if (!it || !s) return null; const tr = getLang() !== 'en'; const rm = !!s.settings.reduceMotion;
  const sv = MS.get(); const players = new Map<string, any>(); if (sv) for (const tm of [sv.cfg.home, sv.cfg.away]) { for (const l of tm.lineup) players.set(l.player.id, l.player); for (const b of tm.bench) players.set(b.id, b); }
  const fx = sv ? MS.fixtureOf(s, sv.fixtureId)?.fx : undefined; const clubId = fx ? (it.side === 'home' ? fx.home : fx.away) : ''; const club: any = clubId ? (clubId === G.MY_ID ? s.club : G.clubDef(s, clubId)) : undefined;
  const reason = reasonText(it.reasonKey, tr, it.injuryType); const inj = it.reasonKey === 'injury';
  return <div className={`sb${rm ? ' rm' : ''}${out ? ' sb-out' : ''}`} aria-label={`${it.outName} → ${it.inName}`}>
    <div className="sb-h"><svg width="12" height="12" viewBox="0 0 24 24" aria-hidden><path d="M7 4v13m0 0-3-3m3 3 3-3M17 20V7m0 0-3 3m3-3 3 3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg><b>{tr ? 'OYUNCU DEĞİŞİKLİĞİ' : 'SUBSTITUTION'}</b>{club && <span className="sb-tm"><Emblem club={club} size={13} />{club.short}</span>}<span className="sb-min">{t.min}</span></div>
    <div className="sb-body">
      <div className="sb-p out"><Photo portrait={players.get(it.outPid)?.portrait} /><span className="sb-t"><b>{surname(it.outName)}</b><em><Arrow up={false} />{tr ? 'ÇIKAN OYUNCU' : 'PLAYER OFF'}</em></span></div>
      <div className="sb-p in"><Photo portrait={players.get(it.inPid)?.portrait} /><span className="sb-t"><b>{surname(it.inName)}</b><em><Arrow up />{tr ? 'GİREN OYUNCU' : 'PLAYER ON'}</em></span></div>
    </div>
    <div className={`sb-r${inj ? ' inj' : ''}`}>{inj && <span aria-hidden>✚ </span>}{reason}{it.subNo && it.max ? ` · ${it.subNo}/${it.max}` : ''}</div>
    <div className="sb-bars"><i className="o" /><i className="n" /></div>
  </div>;
}
