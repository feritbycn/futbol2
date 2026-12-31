import { useSubPage } from '../game/friendsLive';
import { adPaused, adLbl } from '../game/adPause';
import { AdPauseNote } from '../ui/AdPauseNote';
import * as TE from '../game/tdEco';
import { ECO } from '../game/ecoCfg';
import { useState } from 'react';
import * as G from '../game/state';
import * as K from '../game/coach';
import * as Pr from '../game/prep';
import * as P from '../game/packs';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { playAd } from '../game/ads';
import { Page } from './main';
import { Modal } from '../ui/common';
import { CoachCard, CoachListCard, StarRow, SpIcons, specText, rarityText } from '../ui/CoachCard';
import { FitName } from '../ui/card';
import { asset, Flag } from '../ui/common';
import { FlipBox } from '../ui/FlipBox';
import { TD_CHARS } from '../game/coachCatalog';
import { Select } from '../ui/Select';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const ERR: Record<string, [string, string]> = { in_match: ['Aktif maçta değişiklik yapılamaz.', 'No changes during a match.'], no_money: ['Yetersiz bakiye.', 'Not enough money.'], no_gold: ['Yetersiz altın.', 'Not enough gold.'], price_changed: ['Fiyat değişti.', 'Price changed.'], already_set: ['Bu maç için prim zaten belirlendi.', 'Prime already set.'], already_used: ['Bu destek bu maç için kullanıldı.', 'Support already used.'], no_slump: ['Kötü seri yok.', 'No losing streak.'], not_eligible: ['Uygun değil.', 'Not eligible.'], min_squad: ['Kadro en az 18 oyuncu olmalı.', 'Squad needs 18+.'] };
const er = (e?: string) => { const x = e && ERR[e]; return x ? L(...x) : e || ''; };
const SPEC: Record<string, [string, string]> = { attack: ['Hücum', 'Attack'], defense: ['Savunma', 'Defense'], tactic: ['Taktik', 'Tactics'], youth: ['Genç', 'Youth'], motivation: ['Motivasyon', 'Motivation'], fitness: ['Kondisyon', 'Fitness'], tournament: ['Turnuva', 'Tournament'], crisis: ['Kriz', 'Crisis'] };
const CAUSE: Record<string, [string, string]> = { position: ['Mevki uyumsuzluğu', 'Out-of-position players'], pressure: ['Rakip baskısı', 'Opponent pressure'], fitness: ['Düşük kondisyon', 'Low fitness'], morale: ['Düşük moral', 'Low morale'], defense: ['Savunma hatası', 'Defensive errors'], chemistry: ['Diziliş uyumu', 'Chemistry'], injury: ['Sakatlıklar', 'Injuries'], attack: ['Hücum verimsizliği', 'Attack inefficiency'], opponent: ['Rakip farkı', 'Opponent gap'] };

const PACK_NAME: Record<string, [string, string]> = { bronze: ['Bronz Teknik Direktör Paketi', 'Bronze Coach Pack'], silver: ['Gümüş Teknik Direktör Paketi', 'Silver Coach Pack'], gold: ['Altın Teknik Direktör Paketi', 'Gold Coach Pack'], premium: ['Premium Teknik Direktör Paketi', 'Premium Coach Pack'] };
const bar = (v: number) => <span className="bar"><i style={{ width: `${Math.max(3, Math.min(100, v))}%` }} /></span>;
/** TD kartı arka yüzü: uzmanlıklar, taktik yetenekleri, analiz, motivasyon ve gelişim etkileri (gerçek TD verisi). */
function CoachBack({ c }: { c: K.Coach }) {
  const need = c.level * 40, ab: [string, number][] = [[L('Hücum', 'Attack'), c.attrs.attack], [L('Savunma', 'Defense'), c.attrs.defense], [L('Taktik', 'Tactics'), c.attrs.tactic], [L('Liderlik', 'Leadership'), c.attrs.people], [L('Kondisyon yönetimi', 'Fitness management'), c.attrs.fitness], [L('Genç futbolcu geliştirme', 'Youth development'), c.attrs.youth], [L('Rakip analizi', 'Opponent analysis'), c.attrs.analysis], [L('Kriz yönetimi', 'Crisis management'), c.attrs.crisis]];
  return <div className="tdb"><div className="row" style={{ justifyContent: 'space-between' }}><b style={{ fontSize: 15 }}>{c.name}</b><span>GEN <b className="gold">{c.gen}</b> · {L('Sv', 'Lv')} {c.level}</span></div>
    <h4>{L('Özel uzmanlıklar', 'Special specialties')}</h4><div className="tdc-sp">{(c.sp12 || []).map((x) => <em key={x}>{specText(x)}</em>)}</div>
    <h4>{L('Taktik yetenekleri', 'Tactical abilities')}</h4>{ab.map(([l, v]) => <div className="r" key={l}><span>{l}</span>{bar(v)}<b>{v}</b></div>)}
    <h4>{L('Gelişim', 'Development')}</h4><div className="r"><span>XP</span>{bar(Math.round((c.xp / need) * 100))}<b>{c.xp}</b></div><div className="r"><span>{L('Potansiyel', 'Potential')}</span>{bar(c.potential)}<b>{c.potential}</b></div>
    <div className="sm mut">{K.stageTxt(c.stars)} · {rarityText(c.stars)} · {L('Yıldız karar kalitesine sınırlı katkı verir; galibiyet garantisi yoktur.', 'Stars add limited decision quality; no win guarantee.')}</div></div>;
}
/** TD detay bölümleri: yalnız gerçek TD verisi; futbolcu yetenekleri (Yetenekler sekmesi) yok. Veri yoksa "Veri bulunmuyor". */
export const NODATA = 'Veri bulunmuyor';
function TdSections({ c }: { c: K.Coach }) {
  const nd = L(NODATA, 'No data'), rec = c.rec, win = rec.m > 0 ? `%${K.winPct(rec)}` : '—';
  const sec = (title: string, rows: [string, any][]) => <div className="tds" data-sec={title}><h4>{title}</h4>{rows.map(([k, v]) => <div className="r" key={k}><span>{k}</span><b>{v === undefined || v === null || v === '' ? nd : v}</b></div>)}</div>;
  return <div className="tdd-secs">
    {sec(L('Genel', 'General'), [[L('Ad', 'Name'), c.name], ['GEN', c.gen], [L('Seviye', 'Level'), c.level], [L('Nadirlik', 'Rarity'), rarityText(c.stars)], [L('Uzmanlık', 'Specialty'), (c.sp12 || []).map(specText).join(' · ') || L(...SPEC[c.spec])]])}
    {sec(L('Kariyer', 'Career'), [[L('Yönettiği maç', 'Matches managed'), rec.m], [L('Galibiyet / Beraberlik / Mağlubiyet', 'W / D / L'), `${rec.w} / ${rec.d} / ${rec.l}`], [L('Kazanma oranı', 'Win rate'), win], [L('Kupa', 'Cups'), rec.cups], [L('Önceki kulüpler', 'Previous clubs'), c.clubs.length ? c.clubs.map((x) => `${x.club} S${x.season}: ${x.rec.m}m ${x.rec.w}G`).join(' · ') : '']])}
    {sec(L('Taktik ve uzmanlık', 'Tactics & specialties'), K.ATTRS.map((a) => [a, c.attrs[a]] as [string, any]))}
    {sec(L('Sözleşme ve ekonomi', 'Contract & economy'), [[L('Maç başı ücret', 'Wage per match'), `${c.salary.toLocaleString()} Altın`], [L('Kalan sözleşme', 'Contract left'), `${c.seasonsLeft} ${L('sezon', 'seasons')}`], [L('İşe alma maliyeti', 'Hire cost'), `${K.hireFee(c).toLocaleString()} Altın`]])}
  </div>;
}
function Detail({ c, gender, onClose, children }: { c: K.Coach; gender: 'M' | 'F'; onClose: () => void; children?: any }) {
  return <Modal onClose={onClose}><div className="tdd"><div className="tdd-l"><FlipBox front={<div style={{ width: '100%' }}><CoachCard c={c} gender={gender} /></div>} back={<CoachBack c={c} />} /></div><div className="tdd-r">
    <TdSections c={c} />
    {children}<button className="btn sec full" style={{ minHeight: 44, marginTop: 6 }} onClick={onClose}>{L('Kapat', 'Close')}</button></div></div></Modal>;
}
function Reveal({ c, gender, onClose }: { c: K.Coach; gender: 'M' | 'F'; onClose: () => void }) {
  const gold = c.stars >= 5; return <div className={`tdp${gold ? ' gold' : ''}`} role="dialog" onClick={onClose}><div className="tdp-box">
    {gold && Array.from({ length: 18 }, (_, i) => <span key={i} className="spark" style={{ ['--dx' as any]: `${Math.cos(i * 0.35) * 150}px`, ['--dy' as any]: `${Math.sin(i * 0.35) * 190}px`, animationDelay: `${(i % 6) * 0.08}s` }} />)}
    {gold && <div className="stc-t" style={{ textAlign: 'center', marginBottom: 6 }}>{L('5 YILDIZLI EFSANE!', '5-STAR LEGEND!')}</div>}<CoachCard c={c} gender={gender} />
    <button className="btn full" style={{ minHeight: 46, marginTop: 8 }}>{L('Devam', 'Continue')}</button></div></div>;
}
function PackBuy({ type, gender, onBuy, onClose, oddsOnly }: { type: K.CoachPackType; gender: 'M' | 'F'; onBuy: () => void; onClose: () => void; oddsOnly?: boolean }) {
  const i = K.packInfo(type), odds = K.oddsFor(type, gender);
  return <Modal onClose={onClose}><h3 style={{ marginTop: 0 }}>{L(...PACK_NAME[type])}</h3>
    <table className="sm" style={{ width: '100%' }}><tbody>{odds.map((o) => <tr key={o.stars}><td><StarRow n={o.stars} /></td><td>{rarityText(o.stars)}</td><td style={{ textAlign: 'right' }}><b>%{o.pct}</b></td></tr>)}<tr><td colSpan={2}><b>{L('Toplam', 'Total')}</b></td><td style={{ textAlign: 'right' }}><b>%{Math.round(odds.reduce((a, x) => a + x.pct, 0) * 10) / 10}</b></td></tr></tbody></table>
    <p className="sm mut">{type === 'premium' ? L('Premium takım elbiseli 5★ erkek karakterler yalnız bu pakette çıkar.', 'Premium suited 5★ male characters only drop here.') : L('Premium erkek 5★ karakterler bu paketten çıkmaz.', 'Premium male 5★ characters do not drop here.')} {L('Oranlar paket açılmadan önce gösterilir; kazanma garantisi yoktur.', 'Odds are shown before opening; no win guarantee.')}</p>
    {!oddsOnly && <button className="btn full" style={{ minHeight: 46 }} onClick={onBuy}>{L('Satın al ve aç', 'Buy and open')} · {P.dCost(i.cost)} {L('Elmas', 'Diamonds')}</button>}<button className="btn sec full" style={{ minHeight: 44, marginTop: 6 }} onClick={onClose}>{L('Vazgeç', 'Cancel')}</button></Modal>;
}
/** Koleksiyon + pazar (arama): filtreler yıldız/uzmanlık/sahiplik/GEN/seviye/nadirlik. */
type Row = K.Coach & { fee?: number; have?: boolean };
const SORTS: [string, string, string][] = [['gen', 'GEN (yüksek)', 'GEN (high)'], ['lvl', 'Seviye', 'Level'], ['stars', 'Yıldız', 'Stars'], ['fee', 'İşe alma maliyeti (düşük)', 'Hire cost (low)'], ['name', 'İsim', 'Name']];
/** Filtre + sıralama çubuğu (ortak): yıldız oval kapsülleri, uzmanlık, ülke, GEN/seviye alt sınırı, sıralama. */
function useCoachFilter(rows0: Row[]) {
  const [q, setQ] = useState(''), [star, setStar] = useState(0), [sp, setSp] = useState(''), [cc, setCc] = useState(''), [minGen, setMinGen] = useState(0), [minLv, setMinLv] = useState(0), [sort, setSort] = useState('gen');
  const countries = Array.from(new Set(rows0.map((c) => c.cc || '').filter(Boolean))).sort();
  const rows = rows0.filter((c) => (!q || c.name.toLowerCase().includes(q.toLowerCase())) && (!star || c.stars === star) && (!sp || (c.sp12 || []).includes(sp)) && (!cc || c.cc === cc) && c.gen >= minGen && c.level >= minLv).sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'stars' ? b.stars - a.stars || b.gen - a.gen : sort === 'lvl' ? b.level - a.level : sort === 'fee' ? (a.fee ?? K.hireFee(a)) - (b.fee ?? K.hireFee(b)) : b.gen - a.gen);
  const bar = <div className="tdf">
    <input className="inp" style={{ width: '100%', minHeight: 42 }} placeholder={L('Teknik direktör ara…', 'Search coaches…')} value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="tdf-pills">{[0, 1, 2, 3, 4, 5].map((n) => <button key={n} className={`tdf-pill${star === n ? ' on' : ''}`} onClick={() => setStar(n)}>{n ? `${n}★` : L('Tümü', 'All')}</button>)}</div>
    <div className="tdf-sel"><Select value={sp} onChange={(e) => setSp(e.target.value)}><option value="">{L('Uzmanlık', 'Specialty')}</option>{K.SP12.map((x) => <option key={x} value={x}>{specText(x)}</option>)}</Select>
      <Select value={cc} onChange={(e) => setCc(e.target.value)}><option value="">{L('Ülke', 'Country')}</option>{countries.map((x) => <option key={x} value={x}>{x}</option>)}</Select>
      <Select value={minGen} onChange={(e) => setMinGen(Number(e.target.value))}>{[0, 55, 65, 75, 85].map((v) => <option key={v} value={v}>{v ? `GEN ≥ ${v}` : 'GEN'}</option>)}</Select>
      <Select value={minLv} onChange={(e) => setMinLv(Number(e.target.value))}>{[0, 2, 3, 4].map((v) => <option key={v} value={v}>{v ? `${L('Sv', 'Lv')} ≥ ${v}` : L('Seviye', 'Level')}</option>)}</Select>
      <Select value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map(([k, tr, en]) => <option key={k} value={k}>{L(tr, en)}</option>)}</Select></div></div>;
  return { rows, bar };
}
/** Koleksiyon / arama: iki sütunlu eşit kartlar. */
export function CoachBrowse({ mode }: { mode: 'collection' | 'market' }) {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const g = s.club.gender; const st = K.coachSt(s);
  const mine = [st.cur, ...st.owned].filter(Boolean) as K.Coach[]; const [own, setOwn] = useState<'' | 'yes' | 'no'>(''), [sel, setSel] = useState<Row | null>(null);
  const base: Row[] = mode === 'market' ? K.market(s) : K.poolOf(g).map((ch) => { const m = mine.find((c) => c.cid === ch.id); return m ? { ...m, have: true } : { ...K.makeCatalogCoach(`mkt:${ch.id}`, ch, 'preview'), have: false }; });
  const f = useCoachFilter(base.filter((c) => mode === 'market' || !own || (own === 'yes') === !!c.have));
  const hire = (c: K.Coach) => { const r = mut((x: G.Save) => K.hireCandidate(x, c.id)) as { ok: boolean; err?: string }; notify(r.ok ? L('İşe alındı', 'Hired') : er(r.err)); if (r.ok) setSel(null); };
  const appoint = (id: string) => { const r = mut((x: G.Save) => K.assign(x, id)) as { ok: boolean; err?: string }; notify(r.ok ? L('Göreve getirildi: sonraki maçtan geçerli', 'Appointed: from next match') : er(r.err)); if (r.ok) setSel(null); };
  return <>
    {f.bar}{mode === 'collection' && <div className="tdf-pills" style={{ marginTop: 4 }}>{([['', L('Hepsi', 'All')], ['yes', L('Sahip olduklarım', 'Owned')], ['no', L('Sahip olmadıklarım', 'Not owned')]] as const).map(([k, l]) => <button key={k} className={`tdf-pill${own === k ? ' on' : ''}`} onClick={() => setOwn(k)}>{l}</button>)}</div>}
    {f.rows.length === 0 && <div className="card sm mut" style={{ marginTop: 8 }}>{L('Sonuç yok', 'No results')}</div>}
    <div className="tdc-grid" style={{ marginTop: 8 }}>{f.rows.map((c) => <CoachListCard key={c.cid || c.id} c={c} gender={g} dim={mode === 'collection' && !c.have} onOpen={() => setSel(c)} extra={mode === 'market' ? <span className="tdc-fee">{K.hireFee(c).toLocaleString()} Altın</span> : st.owned.some((o) => o.id === c.id) ? <button type="button" className="tdl-btn tdl-go" onClick={() => appoint(c.id)}>{L('Göreve getir', 'Appoint')}</button> : st.cur?.id === c.id ? <span className="tdc-fee">{L('Görevde', 'In charge')}</span> : undefined} />)}</div>
    {sel && <Detail c={sel} gender={g} onClose={() => setSel(null)}>{mode === 'market' ? <HireInfo c={sel} onHire={() => hire(sel)} /> : sel.have ? (st.owned.some((o) => o.id === sel.id) ? <div><div className="sm mut">{st.cur ? L(`Mevcut TD'ye tazminat: ${K.severance(st.cur).toLocaleString()} Altın. Sonraki maçtan geçerli.`, 'Severance applies. Effective from next match.') : L('Sonraki maçtan geçerli.', 'Effective from next match.')}</div><button className="btn full" style={{ minHeight: 46, marginTop: 6 }} onClick={() => { const r = mut((x: G.Save) => K.assign(x, sel.id)) as { ok: boolean; err?: string }; notify(r.ok ? L('Göreve getirildi: sonraki maçtan geçerli', 'Appointed: from next match') : er(r.err)); if (r.ok) setSel(null); }}>{L('Göreve getir', 'Appoint')}</button></div> : <div className="sm gold">{st.cur?.id === sel.id ? L('Şu an görevde', 'Currently in charge') : L('Koleksiyonunda', 'In your collection')}</div>) : <div className="sm mut">{L(sel.stars >= 5 ? 'Paket veya sportif başarı ile edinilir.' : 'Pazardan işe alınabilir, paketten veya şampiyonluk ödülüyle çıkar.', sel.stars >= 5 ? 'Obtained via packs or achievements.' : 'Hire from market, packs or title rewards.')}</div>}</Detail>}
  </>;
}
/** İşe alma bilgisi: sözleşme süresi, işe alma maliyeti ve maç başı ücret; onay öncesi görünür. */
function HireInfo({ c, onHire }: { c: K.Coach; onHire: () => void }) {
  const s = useStore((x) => x.save as G.Save); const fee = K.hireFee(c);
  return <div className="card" style={{ margin: '6px 0' }}><div className="grid3 sm center"><span>{L('Sözleşme', 'Contract')}<br /><b>{Math.max(1, c.seasonsLeft)} {L('sezon', 'seasons')}</b></span><span>{L('İşe alma', 'Hire cost')}<br /><b className="gold">{fee.toLocaleString()} Altın</b></span><span>{L('Maç başı ücret', 'Wage / match')}<br /><b>{c.salary.toLocaleString()} Altın</b></span></div>
    <button className="btn full" style={{ minHeight: 46, marginTop: 8 }} disabled={s.money < fee} onClick={onHire}>{L('İşe Al', 'Hire')} · {fee.toLocaleString()} Altın</button></div>;
}
/** Yatay işe alma/aday kartı. */
function HCard({ c, gender, onView, children, cost }: { c: Row; gender: 'M' | 'F'; onView: () => void; children?: any; cost?: React.ReactNode }) {
  const ch = K.portraitChar(c, gender); const sp = c.sp12 && c.sp12.length ? c.sp12 : ch.sp;
  return <div className={`tdc tdh r${c.stars}`}><div className="tdh-top"><div className="tdh-img"><img src={asset(`td/${ch.img}`)} alt={c.name} loading="lazy" decoding="async" /><span className="tdc-td">TD</span></div>
    <div className="tdh-info"><div className="tdh-name"><Flag cc={c.cc || ch.cc} /><FitName text={c.name} className="tdh-nm" basePx={16} /></div><div className="tdh-pills"><StarRow n={c.stars} size={13} /><span className="tdc-rar" style={{ marginLeft: 'auto' }}>{rarityText(c.stars)}</span></div>
      <div className="tdh-pills"><span className="p">GEN <b>{c.gen}</b></span><span className="p">{L('Sv', 'Lv')} <b>{c.level}</b></span></div><SpIcons ids={sp.slice(0, 3)} /><div className="sm mut" style={{ fontSize: 11 }}>{sp.slice(0, 2).map(specText).join(' · ')}</div></div></div>
    <div className="tdh-bot">{cost}<button className="inc" onClick={onView}>{L('İncele', 'View')}</button>{children}</div></div>;
}
const PACK_STAR_RANGE = (t: K.CoachPackType, g: 'M' | 'F') => { const o = K.oddsFor(t, g).map((x) => x.stars); return o.length ? `${Math.min(...o)}★–${Math.max(...o)}★` : ''; };
function PackTile({ type, gender, onOdds, onOpen }: { type: K.CoachPackType; gender: 'M' | 'F'; onOdds: () => void; onOpen: () => void }) {
  const i = K.packInfo(type);
  return <div className={`tdk ${type}`}><div className="tdk-art" aria-hidden="true"><i /><i /><i>★</i></div><div className="tdk-name">{L(...PACK_NAME[type])}</div>
    <div className="tdk-meta"><span>{PACK_STAR_RANGE(type, gender)}</span><span className="tdk-price">{P.dCost(i.cost)} {L('Elmas', 'Diamonds')}</span></div>
    <div className="tdk-btns"><button className="o" onClick={onOdds}>{L('Oranları gör', 'See odds')}</button><button className="b" onClick={onOpen}>{L('Paketi Aç', 'Open pack')}</button></div></div>;
}
/** İşe Al sekmesi: filtre/sıralama + yatay kartlar + işe alma öncesi sözleşme/maliyet/ücret bilgisi. */
function HireList() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const g = s.club.gender; const [sel, setSel] = useState<Row | null>(null), [conf, setConf] = useState<Row | null>(null);
  const f = useCoachFilter(K.market(s));
  const hire = (c: K.Coach) => { const r = mut((x: G.Save) => K.hireCandidate(x, c.id)) as { ok: boolean; err?: string }; notify(r.ok ? L('İşe alındı', 'Hired') : er(r.err)); if (r.ok) { setSel(null); setConf(null); } };
  return <div style={{ marginTop: 8 }}>{f.bar}{f.rows.length === 0 && <div className="card sm mut">{L('Sonuç yok', 'No results')}</div>}
    <div style={{ marginTop: 8 }}>{f.rows.map((c) => <HCard key={c.id} c={c} gender={g} onView={() => setSel(c)} cost={<span className="fee">{K.hireFee(c).toLocaleString()} Altın</span>}><button className="hire" disabled={s.money < K.hireFee(c)} onClick={() => setConf(c)}>{L('İşe Al', 'Hire')}</button></HCard>)}</div>
    {sel && <Detail c={sel} gender={g} onClose={() => setSel(null)}><HireInfo c={sel} onHire={() => hire(sel)} /></Detail>}
    {conf && <Modal onClose={() => setConf(null)}><h3 style={{ marginTop: 0 }}>{conf.name}</h3><HireInfo c={conf} onHire={() => hire(conf)} /><button className="btn sec full" style={{ minHeight: 44 }} onClick={() => setConf(null)}>{L('Vazgeç', 'Cancel')}</button></Modal>}</div>;
}
function Card({ c, children, onOpen }: { c: K.Coach; children?: any; onOpen?: () => void }) { const g = useStore((x) => (x.save as G.Save).club.gender); return <div className="card" style={{ padding: 8 }}><CoachCard c={c} gender={g} compact onClick={onOpen} /><div className="sm mut" style={{ margin: '4px 0' }}>{(c.sp12 || []).map(specText).join(' · ') || L(...SPEC[c.spec])} · {c.rec.m} {L('maç', 'm')} {c.rec.w}G {c.rec.d}B {c.rec.l}M · {c.rec.cups} {L('kupa', 'cups')}</div>{children}</div>; }
/** Doğrudan satış onayı: brüt, işlem kesintisi, (aktif TD ise) fesih bedeli ve net gelir; fiyat değişirse işlem reddedilir. */
function SellModal({ c, onClose }: { c: K.Coach; onClose: () => void }) {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const q = TE.saleQuote(s, c); const left = ECO.td.sellPerSeason - TE.salesThisSeason(s); const [busy, setBusy] = useState(false);
  const why = left <= 0 ? L('Bu sezon satış limiti doldu', 'Season sale limit reached') : '';
  const go = () => { if (busy) return; setBusy(true); const r = mut((x: G.Save) => TE.sellCoach(x, c.id, q.net)) as TE.SaleRes; setBusy(false); if (r.ok && r.op) { void TE.reportSale(r.op); notify(L(`${c.name} satıldı: +${r.op.net.toLocaleString()} Altın`, `${c.name} sold: +${r.op.net.toLocaleString()} Altın`)); onClose(); } else notify(r.err === 'price_changed' ? L('Fiyat değişti; yeniden kontrol et', 'Price changed') : r.err === 'season_limit' ? why : r.err === 'in_match' ? L('Maç sırasında satılamaz', 'Not during a match') : L('Satış yapılamadı', 'Could not sell')); };
  return <Modal onClose={onClose}><h3 className="gold" style={{ marginTop: 0 }}>{L('Teknik direktörü sat', 'Sell head coach')}</h3>
    <div className="sm"><b>{c.name}</b> · GEN {c.gen} · {c.stars}★ · {L('Sv', 'Lv')} {c.level}{q.active && <span className="gold"> · {L('aktif TD', 'active')}</span>}</div>
    <div className="kv2 sm" style={{ margin: '8px 0', display: 'grid', gridTemplateColumns: '1fr auto', gap: '4px 10px' }}>
      <span>{L('Piyasa değeri', 'Market value')}</span><b>{q.value.toLocaleString()} Altın</b><span>{L('Satış teklifi', 'Offer')} (%{q.pct})</span><b>{q.gross.toLocaleString()} Altın</b><span>{L('İşlem kesintisi', 'Fee')} (%{ECO.td.sellFeePct})</span><b className="dn">−{q.fee.toLocaleString()} Altın</b>
      {q.active && <><span>{L('Fesih bedeli', 'Termination cost')}</span><b className="dn">−{q.severance.toLocaleString()} Altın</b></>}<span><b>{L('Net gelir', 'Net')}</b></span><b className="gold">{q.net.toLocaleString()} Altın</b></div>
    {q.active && <p className="sm mut">{L('Aktif TD satılırsa görev boşalır; yeni TD atanana kadar teknik direktörsüz oynanır.', 'Selling the active coach leaves the post vacant.')}</p>}
    <p className="sm mut">{L(`Bu sezon kalan satış hakkı: ${Math.max(0, left)}. Satış geri alınamaz.`, `Sales left this season: ${Math.max(0, left)}. Irreversible.`)}</p>
    <div className="row2" style={{ gap: 8 }}><button className="btn sec" style={{ flex: 1, minHeight: 44 }} onClick={onClose}>{L('Vazgeç', 'Cancel')}</button><button className="btn danger" style={{ flex: 1, minHeight: 44 }} disabled={busy || !!why} title={why} onClick={go}>{L('Sat', 'Sell')} · {q.net.toLocaleString()} Altın</button></div></Modal>;
}
export function CoachHubScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [tab, setTab] = useState<'coach' | 'coll' | 'slump' | 'prime'>('coach'); useSubPage('coachHub', tab); const [sub, setSub] = useState<'packs' | 'mine' | 'hire'>('packs'); const [oddsOnly, setOddsOnly] = useState<K.CoachPackType | null>(null); const [buy, setBuy] = useState<K.CoachPackType | null>(null), [rev, setRev] = useState<K.Coach | null>(null), [det, setDet] = useState<K.Coach | null>(null), [sell, setSell] = useState<K.Coach | null>(null); const st = K.coachSt(s); const f = G.myFixture(s);
  const run = <T extends { ok: boolean; err?: string }>(fn: (x: G.Save) => T, okMsg: string) => { const r = mut((x: G.Save) => fn(x)) as T; notify(r.ok ? okMsg : er(r.err)); };
  const sl = Pr.slumpActive(s); const used = Pr.tempOf(s)?.used || [];
  return <Page title={L('Teknik Direktör', 'Head Coach')} back><div className="span2 ch-wrap">
    <div className="seg">{(['coach', 'coll', 'slump', 'prime'] as const).map((k) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{k === 'coach' ? L('Kadro', 'Coach') : k === 'coll' ? L('Koleksiyon', 'Collection') : k === 'slump' ? L('Analiz', 'Analysis') : L('Prim', 'Bonus')}</button>)}</div>
    {tab === 'coll' && <CoachBrowse mode="collection" />}
    {rev && <Reveal c={rev} gender={s.club.gender} onClose={() => setRev(null)} />}{buy && <PackBuy type={buy} gender={s.club.gender} onClose={() => setBuy(null)} onBuy={() => { const i = K.packInfo(buy); const r = mut((x: G.Save) => { const b = K.buyPack(x, buy, i.cost); if (!b.ok) return b as any; return { ...K.openPack(x, b.pack!.id), bought: true } as any; }) as any; if (r.ok) setRev(r.coach); else notify(er(r.err)); setBuy(null); }} />}{oddsOnly && <PackBuy type={oddsOnly} gender={s.club.gender} oddsOnly onBuy={() => undefined} onClose={() => setOddsOnly(null)} />}{sell && <SellModal c={sell} onClose={() => setSell(null)} />}{det && <Detail c={det} gender={s.club.gender} onClose={() => setDet(null)} />}
    {tab === 'coach' && <>
      {st.cur ? <Card c={st.cur} onOpen={() => setDet(st.cur)}><button className="btn sec sm" onClick={() => run((x) => K.dismiss(x), L('Görevden alındı', 'Dismissed'))}>{L('Görevden al', 'Dismiss')} ({K.severance(st.cur).toLocaleString()} Altın)</button> <button className="btn sm" onClick={() => setSub(st.owned.length ? 'mine' : 'hire')}>{L('TD değiştir', 'Change coach')}</button> <button className="btn danger sm" onClick={() => setSell(st.cur)}>{L('Sat', 'Sell')} (~{TE.saleQuote(s, st.cur).net.toLocaleString()} Altın)</button></Card> : <div className="card muted">{L('Teknik direktör yok.', 'No head coach.')}</div>}
      <div className="seg" style={{ marginTop: 8 }}>{(['packs', 'mine', 'hire'] as const).map((k) => <button key={k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{k === 'packs' ? L('Paketler', 'Packs') : k === 'mine' ? L('Adaylarım', 'My candidates') : L('İşe Al', 'Hire')}</button>)}</div>
      {sub === 'packs' && <>
        <div className="tdk-grid" style={{ marginTop: 8 }}>{(Object.keys(K.COACH_PACKS) as K.CoachPackType[]).map((t) => <PackTile key={t} type={t} gender={s.club.gender} onOdds={() => setOddsOnly(t)} onOpen={() => setBuy(t)} />)}</div>
        {st.inv.filter((p) => !p.opened).map((p) => <button key={p.id} className="btn full" style={{ marginTop: 6 }} onClick={() => { const r = mut((x: G.Save) => K.openPack(x, p.id)) as any; if (r.ok) setRev(r.coach); else notify(er(r.err)); }}>{L('Aç', 'Open')}: {L(...PACK_NAME[p.type])}</button>)}
      </>}
      {sub === 'mine' && <div style={{ marginTop: 8 }}>{st.owned.length === 0 && <div className="card sm mut">{L('Henüz adayın yok. Paket aç veya işe al.', 'No candidates yet. Open a pack or hire.')}</div>}{st.owned.map((c) => <HCard key={c.id} c={c} gender={s.club.gender} onView={() => setDet(c)} cost={<span className="fee">{L('Ücret', 'Wage')} {c.salary.toLocaleString()} Altın/{L('maç', 'm')}</span>}><button className="hire" onClick={() => run((x) => K.assign(x, c.id), L('Atandı: sonraki maçtan geçerli', 'Assigned: from next match'))}>{L('Göreve getir', 'Appoint')}</button><button className="hire" style={{ background: 'transparent', border: '1px solid #ef4444', color: '#fca5a5' }} onClick={() => setSell(c)}>{L('Sat', 'Sell')}</button></HCard>)}</div>}
      {sub === 'mine' && ((st as any).sales || []).length > 0 && <div className="card sm"><b>{L('Satış geçmişi', 'Sales history')}</b>{((st as any).sales as any[]).slice(0, 8).map((x, i) => <div key={i} className="row" style={{ justifyContent: 'space-between', gap: 6 }}><span>{x.name} · GEN {x.gen} · {x.stars}★{x.active ? ` · ${L('aktif', 'active')}` : ''}</span><b className="gold">+{x.net.toLocaleString()} Altın</b></div>)}</div>}
      {sub === 'hire' && <HireList />}
      {K.retiredCandidates(s).length > 0 && <><h3>{L('Emekli futbolcu adayları', 'Retiring players')}</h3>{K.retiredCandidates(s).map((p) => <button key={p.id} className="btn sec full" style={{ marginTop: 6 }} onClick={() => run((x) => K.fromPlayer(x, p.id), L('Antrenör adayı oldu', 'Became coach candidate'))}>{p.name} · {p.age} · {p.position}</button>)}</>}
      {(() => { const o = K.offerFor(s); return o ? <div className="card"><b>{L('Başka kulüpten teklif', 'Offer from another club')}</b>: {o.club} · {o.fee.toLocaleString()} Altın <button className="btn sm" onClick={() => run((x) => K.acceptOffer(x, o.id), L('Teklif kabul edildi', 'Accepted'))}>{L('Kabul', 'Accept')}</button></div> : null; })()}
      {st.awards.length > 0 && <div className="card">{L('Ayın teknik direktörü ödülü', 'Coach of the month')}: {st.awards.length}</div>}
    </>}
    {tab === 'slump' && <>{!sl.active ? <div className="card muted">{L('Şu an kötü seri yok (3 üst üste yenilgi ya da son 5 maçta 4 yenilgi; ilk 10 maçta 2 üst üste yenilgi erken destek açar).', 'No losing streak right now.')}</div> : <>
      <div className="card"><b>{L('Teknik Analiz Merkezi', 'Technical Analysis')}</b> · {sl.why === 'early' ? L(`İlk maçlarda ${sl.n} üst üste yenilgi — erken destek`, `${sl.n} straight early losses — early support`) : sl.why === 'streak3' ? L(`${sl.n} üst üste yenilgi`, `${sl.n} straight losses`) : L('Son 5 maçta 4 yenilgi', '4 losses in last 5')}
        {Pr.reasons(s).map((r) => <div key={r.kind} className="sm">• {L(...CAUSE[r.kind])}: {r.text}</div>)}{!Pr.reasons(s).length && <div className="sm mut">{L('Belirgin tek neden bulunamadı.', 'No single clear cause.')}</div>}
        <RecBox s={s} run={run} /><div className="sm mut">{L('Ücretsiz öneri: ', 'Free advice: ')}{Pr.advice(s).join(', ')}</div></div>
      {(['morale', 'fitness'] as const).map((k) => <button key={k} className="btn sec full" style={{ marginTop: 6 }} disabled={adPaused('analysis') || used.includes(`team:${k}`)} onClick={async () => { if (!f) return; const a = await playAd({ cat: 'analysis', pid: `slump-${f.id}-${k}` }); if (!a.ok) return notify(L('Reklam tamamlanmadı; destek uygulanmadı.', 'Ad not completed; nothing applied.')); run((x) => Pr.teamSupport(x, k), L('Bir maçlık destek uygulandı', 'One-match support applied')); }}>{k === 'morale' ? L(`Takım morali +${Pr.TEAM_SUPPORT.morale} (${adLbl('analysis', 'reklam', 'ücretsiz')}, 1 maç)`, `Team morale +${Pr.TEAM_SUPPORT.morale} (ad, 1 match)`) : L(`İlk 11 kondisyon +${Pr.TEAM_SUPPORT.fitness} (${adLbl('analysis', 'reklam', 'ücretsiz')}, 1 maç)`, `XI fitness +${Pr.TEAM_SUPPORT.fitness} (ad, 1 match)`)}</button>)}
      <AdPauseNote k="analysis" /><p className="sm mut">{L('Reklam isteğe bağlı; galibiyet garantisi yok. Etki maç bitince kalkar. Bireysel moral/kondisyon desteği oyuncu ekranındadır.', 'Optional ad; no win guarantee. Effect ends after the match.')}</p></>}</>}
    {tab === 'prime' && <>{!f ? <div className="card muted">{L('Maç yok.', 'No match.')}</div> : <>
      <div className="card"><b>{L('Maç primi', 'Match bonus')}</b> · {Pr.ctxOf(s, f)}</div>
      {Pr.PRIME_TIERS.map((t, i) => [false, true].map((cond) => (i === 0 && cond) ? null : <button key={`${i}${cond}`} className="btn sec full" style={{ marginTop: 6 }} onClick={() => run((x) => Pr.setPrime(x, i, cond, t.amt), L('Prim belirlendi', 'Bonus set'))}>{t.amt.toLocaleString()} Altın → +{t.pts} {L('motivasyon', 'motivation')}{t.amt && cond ? ` · ${L('yalnız galibiyette (rezerv, yoksa iade)', 'win-only (reserved, refunded if not)')}` : ''}</button>))}
      <p className="sm mut">{L('Maç başladıktan sonra değişmez. Etki geçicidir, moral yükseldikçe azalır, 100 üst sınır.', 'Locked once the match starts; temporary; diminishing returns.')}</p></>}</>}
  </div></Page>;
}

/** Aşama 26: önerilen ilk 11/taktik — yalnız ÖNERİ; oyuncu onaylamadan hiçbir şey değişmez. Gerçek etkin güç karşılaştırması gösterilir. */
function RecBox({ s, run }: { s: G.Save; run: (fn: (x: G.Save) => { ok: boolean; err?: string }, okMsg: string) => void }) {
  const rec = Pr.recommendLineup(s); if (!rec) return null; const better = rec.power > rec.current + 0.4; const tr = getLang() !== 'en';
  return <div className="card sm" style={{ marginTop: 6 }}><b>{tr ? 'Önerilen ilk 11' : 'Suggested lineup'}</b> · {rec.formationId}<div className="mut">{tr ? 'Etkin güç' : 'Effective power'}: {Math.round(rec.current)} → {Math.round(rec.power)}{rec.changed ? ` · ${rec.changed} ${tr ? 'değişiklik' : 'changes'}` : ''}</div>
    <div className="mut">{rec.reason}. {tr ? 'Öneri bir garanti değildir; onaylamazsan kadron değişmez.' : 'A suggestion, not a guarantee; nothing changes unless you confirm.'}</div>
    <button className="btn sec" style={{ marginTop: 6 }} disabled={!better && !rec.changed} onClick={() => run((x) => Pr.applyRecommended(x, Pr.recommendLineup(x)!), tr ? 'Önerilen kadro uygulandı' : 'Suggested lineup applied')}>{better || rec.changed ? (tr ? 'Öneriyi uygula' : 'Apply suggestion') : (tr ? 'Kadro zaten uygun' : 'Lineup already fine')}</button></div>;
}
