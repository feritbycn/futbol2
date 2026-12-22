import { FormationBadge } from './FormationMini';
import React from 'react';
import { getLang } from '../i18n';
import { asset, Flag, Icon } from './common';
import { StarRow, specText } from './CoachCard';
import * as K from '../game/coach';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const SP_SHORT: Record<string, [string, string]> = { attack: ['Hücum', 'Attack'], defense: ['Savunma', 'Defense'], counter: ['Kontra atak', 'Counter'], press: ['Yüksek pres', 'High press'], possession: ['Topa sahip', 'Possession'], youth: ['Genç geliştirme', 'Youth dev.'], fitness: ['Kondisyon', 'Fitness'], motivation: ['Motivasyon', 'Motivation'], analysis: ['Rakip analizi', 'Analysis'], subs: ['Değişiklik', 'Subs'], tacticChange: ['Taktik değişimi', 'Tactics'], bigMatch: ['Büyük maç', 'Big match'] };
const SP_ICON: Record<string, string> = { attack: 'boot', defense: 'shield', counter: 'run', press: 'target', possession: 'ball', youth: 'trend', fitness: 'dumbbell', motivation: 'megaphone', analysis: 'chart', subs: 'swap', tacticChange: 'tactics', bigMatch: 'trophy' };
/** Takımım ekranı kompakt TD paneli (≈104 dp): kart görseli + TD/bayrak, ayırıcı, başlık, ad, GEN/Sv/yıldız, uzmanlık kapsülleri, Detay ›. Çerçeve yıldıza göre. */
export function CoachPanel({ c, gender, onOpen, formation, onFormation }: { c: K.Coach; gender: 'M' | 'F'; onOpen: () => void; formation?: string; onFormation?: () => void }) {
  const ch = K.portraitChar(c, gender); const sp = c.sp12 && c.sp12.length ? c.sp12 : ch.sp;
  return <div className={`tdn s${c.stars}`}>
    <i className="tdn-glow" aria-hidden="true" />
    <div className="tdn-top" role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}>
      <div className="tdn-imgcol"><div className="tdn-img"><img src={asset(`td/${ch.img}`)} alt={c.name} decoding="async" /></div><div className="tdn-stars"><StarRow n={c.stars} size={11} /></div></div>
      <div className="tdn-sep" />
      <div className="tdn-body">
        <div className="tdn-kicker"><Icon name="profile" size={12} /> {L('TEKNİK DİREKTÖR', 'HEAD COACH')}</div>
        <div className="tdn-name">{c.name}</div>
        <div className="tdn-meta"><span>GEN <b>{c.gen}</b></span><em className="tdn-dot" /><span>{L('Sv', 'Lv')} <b>{c.level}</b></span></div>
        {/* V4.3.204: TD etiketi ve bayrak fotoğrafın üstünde değil, bilgi alanında (yüzü kapatmaz) */}
        <div className="tdn-tags"><span className="tdn-td">TD</span><span className="tdn-flag"><Flag cc={c.cc || ch.cc} /></span></div>
        <div className="tdn-chips">{sp.slice(0, 3).map((x) => <span key={x} className="tdn-chip"><Icon name={(SP_ICON[x] || 'star') as any} size={12} />{specText(x)}</span>)}</div>
      </div>
    </div>
    <div className="tdn-actions">
      {formation && onFormation ? <FormationBadge id={formation} onClick={onFormation} /> : <span />}
      <button className="tdn-btn" onClick={(e) => { e.stopPropagation(); onOpen(); }}>{L('TD Detay', 'Coach details')} ›</button>
    </div>
  </div>;
}
