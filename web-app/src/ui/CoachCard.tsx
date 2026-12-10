import React from 'react';
import { getLang } from '../i18n';
import { asset, Flag, Bar, Icon } from './common';
import * as K from '../game/coach';
import { FitName } from './card';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export const specText = (id: string) => { const x = K.SP12_LABEL[id]; return x ? L(x[0], x[1]) : id; };
export const rarityText = (stars: number) => (getLang() === 'tr' ? K.RARITY : K.RARITY_EN)[Math.max(1, Math.min(5, stars))];
export const SP_ICON: Record<string, string> = { attack: 'boot', defense: 'shield', counter: 'run', press: 'target', possession: 'ball', youth: 'trend', fitness: 'dumbbell', motivation: 'megaphone', analysis: 'chart', subs: 'swap', tacticChange: 'tactics', bigMatch: 'trophy' };
export const SpIcons = ({ ids, size = 14 }: { ids: string[]; size?: number }) => <span className="tdc-spi">{ids.map((x) => <span key={x} className="tdc-spic" title={specText(x)} aria-label={specText(x)}><Icon name={(SP_ICON[x] || 'star') as any} size={size} /></span>)}</span>;
export const StarRow = ({ n, size = 13 }: { n: number; size?: number }) => <span className="tdc-stars" style={{ fontSize: size }} aria-label={`${n} ${L('yıldız', 'stars')}`}>{Array.from({ length: 5 }, (_, i) => <i key={i} className={i < n ? 'on' : ''}>★</i>)}</span>;
/** Görsel (sabit karakter) + dinamik katman: yıldız, TD simgesi, bayrak, GEN, seviye, XP, uzmanlık, nadirlik. Görsel esnetilmez (contain), ikinci çerçeve eklenmez. */
export function CoachCard({ c, gender, compact, dim, onClick, selected }: { c: K.Coach; gender: 'M' | 'F'; compact?: boolean; dim?: boolean; onClick?: () => void; selected?: boolean }) {
  const ch = K.portraitChar(c, gender); const need = c.level * 40; const sp = (c.sp12 && c.sp12.length ? c.sp12 : ch.sp);
  const Tag: any = onClick ? 'button' : 'div';
  return <Tag type={onClick ? 'button' : undefined} className={`tdc r${c.stars}${compact ? ' compact' : ''}${dim ? ' dim' : ''}${selected ? ' sel' : ''}`} onClick={onClick}>
    <div className="tdc-img" style={{ aspectRatio: `${ch.w}/${ch.h}` }}><img src={asset(`td/${ch.img}`)} alt={c.name} loading="lazy" decoding="async" />
      <span className="tdc-td">TD</span><span className="tdc-flag"><Flag cc={c.cc || ch.cc} /></span></div>
    <div className="tdc-info"><div className="tdc-name">{c.name}</div><StarRow n={c.stars} size={compact ? 11 : 14} />
      <div className="tdc-stats"><span>GEN <b>{c.gen}</b></span><span>{L('Sv', 'Lv')} <b>{c.level}</b></span>{!compact && <span className="tdc-rar">{rarityText(c.stars)}</span>}</div>
      {!compact && <><div className="tdc-xp"><Bar v={Math.min(100, Math.round((c.xp / need) * 100))} kind="y" /><small>XP {c.xp}/{need}</small></div><div className="tdc-sp">{sp.map((x) => <em key={x}>{specText(x)}</em>)}</div></>}
    </div></Tag>;
}

/** Arama/koleksiyon ızgarası kartı: eşit boyut, XP yok, GEN ve Sv ayrı kapsül, uzmanlık ikonları, otomatik küçülen isim, Detayları İncele. */
export function CoachListCard({ c, gender, dim, onOpen, extra }: { c: K.Coach; gender: 'M' | 'F'; dim?: boolean; onOpen: () => void; extra?: React.ReactNode }) {
  const ch = K.portraitChar(c, gender); const sp = c.sp12 && c.sp12.length ? c.sp12 : ch.sp;
  return <div className={`tdc tdl r${c.stars}${dim ? ' dim' : ''}`}>
    <div className="tdc-img tdl-img"><img src={asset(`td/${ch.img}`)} alt={c.name} loading="lazy" decoding="async" /><span className="tdc-td">TD</span><span className="tdc-flag"><Flag cc={c.cc || ch.cc} /></span></div>
    <div className="tdl-body"><FitName text={c.name} className="tdl-name" basePx={14} /><div className="tdl-row"><StarRow n={c.stars} size={12} /><span className="tdc-rar">{rarityText(c.stars)}</span></div>
      <div className="tdl-pills"><span><small>GEN</small><b>{c.gen}</b></span><span><small>{L('SV', 'LV')}</small><b>{c.level}</b></span></div>
      <SpIcons ids={sp.slice(0, 3)} />{extra}
      <button type="button" className="tdl-btn" onClick={onOpen}>{L('Detayları İncele', 'View details')}</button></div></div>;
}
