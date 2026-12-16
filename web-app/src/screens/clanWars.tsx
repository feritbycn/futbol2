// Klan Savaşları (Aşama 95): Savaş Başlat | Aktif Savaşlar | Savaş Geçmişi | İstatistikler. Tüm veri sunucudaki gerçek savaş kayıtlarından gelir; eski lig tablosu kaldırıldı.
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { useStore } from '../game/store';
import { Crest, Tag } from '../ui/common';
import { useApi, Status } from './clanv2';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const ERR: Record<string, [string, string]> = { player_busy: ['Seçilen oyunculardan biri başka bir savaşta.', 'A selected player is in another war.'], not_enough_free: ['Boşta yeterli üye yok (en az 5).', 'Not enough free members (min 5).'], war_active: ['Eş zamanlı ekip sınırına ulaşıldı.', 'Active team limit reached.'], daily_limit: ['Günlük savaş sınırına ulaşıldı.', 'Daily war limit reached.'], forbidden: ['Yalnız başkan/yardımcı savaş başlatabilir.', 'Leaders only.'], already_played: ['Maçın zaten oynandı.', 'Already played.'], not_in_roster: ['Bu savaşın kadrosunda değilsin.', 'Not in this roster.'], locked: ['Süre doldu.', 'Time is up.'], demo_blocked: ['Bu hesapla yapılamaz.', 'Not available.'] };
const errTxt = (e?: string) => (e && ERR[e] ? L(...ERR[e]) : e || L('İşlem yapılamadı.', 'Could not complete.'));
const P = { info: 'M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', swords: 'M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M14.5 6.5 18 3h3v3l-3.5 3.5', clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', x: 'M6 6l12 12M18 6 6 18', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', hist: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2', play: 'M7 5v14l12-7-12-7Z' };
const Ic = ({ d, s = 18 }: { d: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const fmtLeft = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); const m = Math.floor(s / 60); return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const dt = (ts: number) => new Date(ts).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

function Info({ cfg, onClose }: { cfg: any; onClose: () => void }) {
  const c = cfg || {}; const min = (ms: number, d: number) => Math.round((ms ?? d) / 60000);
  const rows: [string, string][] = [
    [L('Katılım şartları', 'Requirements'), L('Başkan veya yardımcı savaş başlatır; en az 5 uygun (boşta) klan üyesi gerekir. Bir oyuncu aynı anda yalnız tek savaşta olabilir; bir klan en fazla ' + (c.maxActive ?? 2) + ' eş zamanlı ekip kurabilir.', 'Leader/deputy starts a war with at least 5 free members.')],
    [L('5v5 ve 10v10', '5v5 and 10v10'), L('5v5 savaşta 5, 10v10 savaşta 10 ayrı futbol maçı oynanır. Her oyuncu kadrodaki kendi rakibiyle eşleşir.', '5 or 10 separate matches.')],
    [L('Rakip eşleştirme', 'Matchmaking'), L(`Seçilen kadronun gücü esas alınır. İlk ${Math.round((c.win1Ms ?? 10000) / 1000)} sn en fazla %${c.pct1 ?? 5} güç ve ${c.lvl1 ?? 1} klan seviyesi farkı, sonra %${c.pct2 ?? 10} ve ${c.lvl2 ?? 2} seviye. Gerçek rakip bulunamazsa benzer güçte simülasyon klanı kullanılabilir (klan puanı/kasa ödülü vermez). Arama oyun kapalıyken de sürer.`, 'Squad strength based; a simulation clan may be used if no real opponent is found.')],
    [L('Süreler', 'Durations'), L(`Rakip bulununca ${min(c.durationMs, 3600000)} dakikalık savaş başlar. Her oyuncu kendi maçını başlatır (4 dk gerçek süre, 90 dk oyun içi); iki gerçek rakip hazır olunca maç oynanır.`, `${min(c.durationMs, 3600000)} minute war.`)],
    [L('Puan hesabı', 'Scoring'), L('Her maç: galibiyet 3, beraberlik 1, mağlubiyet 0. Toplam puanı yüksek klan kazanır; eşitlikte gol averajı, o da eşitse beraberlik.', 'Win 3 / draw 1 / loss 0; tie → goal difference.')],
    [L('Otomatik maç', 'Auto play'), L(`Bitmesine ${min(c.autoStartMs, 300000)} dk kala oynanmamış maçlar son geçerli kadro ve taktiklerle otomatik oynanır. Oynamayan oyuncu mağlup sayılmaz; sonucu maç motoru belirler.`, 'Unplayed matches auto-play near the end.')],
    [L('Bildirimler', 'Notifications'), L(`Rakip bulununca kadrodaki üyelere bildirim gider; bitmesine ${min(c.remindMs, 600000)} dk kala maçını başlatmamış oyunculara hatırlatma gönderilir.`, 'Opponent-found and reminder notifications.')],
    [L('Ödüller', 'Rewards'), L(`Galibiyette klan kasasına ${(c.winReward ?? 250).toLocaleString('tr-TR')} altın, savaş puanı klanın haftalık genel sıralamasına yansır (savaş puanı × ${c.rankMult ?? 20}). Maçlardan oyuncu XP/RP kazanılır.`, 'Win reward to clan treasury; war points feed weekly ranking.')],
    [L('Haftalık sıralama', 'Weekly ranking'), L('Sıralama her Pazartesi 00.00 (Türkiye saati) sıfırlanır; savaş geçmişi ve tüm zamanlar istatistikleri silinmez.', 'Resets Monday 00:00 (Turkey); history is kept.')],
  ];
  return <div className="modal cw-modal" role="dialog" aria-modal="true" onClick={onClose}><div className="cw-info" onClick={(e) => e.stopPropagation()}>
    <div className="row" style={{ alignItems: 'center' }}><b className="sp">{L('Klan Savaşları Nasıl Oynanır?', 'How clan wars work')}</b><button className="cw-ic" onClick={onClose} aria-label={L('Kapat', 'Close')}><Ic d={P.x} /></button></div>
    {rows.map(([h, t], i) => <div key={i} className="cw-rule"><b>{h}</b><p>{t}</p></div>)}
  </div></div>;
}

function Side({ c, big }: { c: any; big?: boolean }) { return <div className="cw-side"><Crest id={c?.crest} size={big ? 44 : 34} /><b className="cw-nm">{c?.name || '—'}</b>{c?.tag && <small className="mut">[{c.tag}]</small>}</div>; }

function Detail({ w, me, onClose }: { w: any; me: number; onClose: () => void }) {
  const nm = (u: number) => w.names?.[u] || `#${Math.abs(u)}`; const mineA = w.a === me;
  return <div className="modal cw-modal" role="dialog" aria-modal="true" onClick={onClose}><div className="cw-info" onClick={(e) => e.stopPropagation()}>
    <div className="row" style={{ alignItems: 'center' }}><b className="sp">{w.A?.name} {w.result ? `${w.result.a}–${w.result.b}` : ''} {w.B?.name}</b><button className="cw-ic" onClick={onClose} aria-label={L('Kapat', 'Close')}><Ic d={P.x} /></button></div>
    <p className="sm mut">{w.size}v{w.size} · {dt(w.endAt || w.startAt)}</p>
    {(w.matches || []).map((m: any, i: number) => <div key={i} className="cw-mrow"><span className="cw-pn">{nm(m.a)}</span><b className={`cw-sc ${m.ga === m.gb ? 'd' : (m.ga > m.gb) === mineA ? 'w' : 'l'}`}>{m.ga} – {m.gb}</b><span className="cw-pn r">{nm(m.b)}</span><small className="mut cw-pt">{m.pa}-{m.pb}{m.auto ? ` · ${L('otomatik', 'auto')}` : ''}</small></div>)}
    {(!w.matches || !w.matches.length) && <p className="sm mut">{L('Henüz oynanan maç yok.', 'No matches played yet.')}</p>}
  </div></div>;
}

function ActiveCard({ w, me, myClan, onStart, busy }: { w: any; me: number; myClan: number; onStart: (id: string) => void; busy: boolean }) {
  const [det, setDet] = useState(false); const total = w.pairs?.length || w.size; const played = (w.matches || []).length; const my = (w.pairs || []).findIndex((p: number[]) => p.includes(me));
  const pr = my >= 0 ? w.pairs[my] : null; const opp = pr ? (pr[0] === me ? pr[1] : pr[0]) : 0; const myDone = (w.matches || []).some((m: any) => m.a === me || m.b === me); const ready = (w.ready || []).includes(me);
  const sa = (w.matches || []).reduce((x: number, m: any) => x + m.pa, 0), sb = (w.matches || []).reduce((x: number, m: any) => x + m.pb, 0); const left = (w.endAt || 0) - Date.now();
  return <div className="cw-card"><div className="cw-vs"><Side c={w.A} /><div className="cw-score"><b>{sa} – {sb}</b><small className="mut">{w.size}v{w.size}</small></div><Side c={w.B} /></div>
    <div className="cw-meta"><span><Ic d={P.clock} s={14} /> {L('Kalan', 'Left')} {left > 0 ? fmtLeft(left) : '00:00'}</span><span>{L('Maç', 'Matches')} {played}/{total}</span>{w.sim && <Tag c="y">{L('Simülasyon', 'Sim')}</Tag>}</div>
    {pr && <p className="sm">{L('Rakibin', 'Your opponent')}: <b>{w.names?.[opp] || `#${Math.abs(opp)}`}</b></p>}
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{pr && !myDone && <button className="btn" disabled={busy || ready} onClick={() => onStart(w.id)}><Ic d={P.play} s={14} /> {ready ? L('Rakip bekleniyor…', 'Waiting…') : L('Maçı Başlat', 'Start match')}</button>}
      <button className="btn sec" onClick={() => setDet(true)}>{L('Sonucu İncele', 'View results')}</button></div>
    {det && <Detail w={w} me={myClan} onClose={() => setDet(false)} />}</div>;
}

export function ClanWars({ clan, onChange }: { clan: any; onChange: () => void }) {
  const notify = useStore((x) => x.notify); const [tick, setTick] = useState(0); const [tab, setTab] = useState<'start' | 'act' | 'hist' | 'stats'>('start'); const [info, setInfo] = useState(false);
  const w = useApi<any>('/api/war/me', [tick]); const [per, setPer] = useState<'wk' | 'all'>('wk'); const st = useApi<any>(tab === 'stats' ? `/api/war/stats?period=${per}` : '', [per, tick, tab]);
  const [size, setSize] = useState<5 | 10>(5); const [sel, setSel] = useState<number[]>([]); const [busy, setBusy] = useState(false); const [det, setDet] = useState<any>(null); const [, force] = useState(0);
  const me = getSess()?.id ?? 0; const mem: any[] = clan.members;
  useEffect(() => { const i = setInterval(() => { force((n) => n + 1); }, 1000); const r = setInterval(() => setTick((n) => n + 1), 20_000); return () => { clearInterval(i); clearInterval(r); }; }, []);
  if (w.loading && !w.d) return <Status loading err="" />; if (w.err) return <Status loading={false} err={w.err} />; const d = w.d;
  const free: number[] = d.freeMembers || []; const ratings: Record<number, number> = d.ratings || {}; const queues: any[] = d.queues || []; const actives: any[] = d.actives || []; const maxA = d.maxActive ?? 2; const can = (n: number) => free.length >= n && queues.length + actives.length < maxA;
  const run = async (p: Promise<any>, ok?: string) => { if (busy) return; setBusy(true); try { const r = await p; notify(r.ok ? (ok || L('Tamam.', 'Done.')) : errTxt(r.data?.error)); } finally { setBusy(false); setTick((x) => x + 1); onChange(); } };
  const toggle = (id: number) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : x.length < size ? [...x, id] : x));
  const avg = (ids: number[]) => (ids.length ? Math.round((ids.reduce((a, u) => a + (ratings[u] || 0), 0) / ids.length) * 10) / 10 : 0);
  const pick = sel.length ? sel : [...free].sort((a, b) => (ratings[b] || 0) - (ratings[a] || 0)).slice(0, size);
  const mineFirst = [...actives].sort((a, b) => Number((b.pairs || []).some((p: number[]) => p.includes(me))) - Number((a.pairs || []).some((p: number[]) => p.includes(me))));
  const TABS: [typeof tab, string][] = [['start', L('Savaş Başlat', 'Start')], ['act', `${L('Aktif Savaşlar', 'Active')}${actives.length ? ` (${actives.length})` : ''}`], ['hist', L('Savaş Geçmişi', 'History')], ['stats', L('İstatistikler', 'Stats')]];
  return <div className="cw">
    <div className="row" style={{ alignItems: 'center', gap: 8 }}><h3 className="sp" style={{ margin: 0 }}><Ic d={P.swords} s={20} /> {L('Klan Savaşları', 'Clan wars')}</h3><button className="cw-ic" onClick={() => setInfo(true)} aria-label={L('Bilgi', 'Info')}><Ic d={P.info} s={18} /></button></div>
    <div className="cw-tabs" role="tablist">{TABS.map(([k, lb]) => <button key={k} role="tab" aria-selected={tab === k} className={`cw-tab${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{lb}</button>)}</div>
    {tab === 'start' && <>
      {d.canManage ? <div className="cw-card">
        <div className="row" style={{ gap: 6 }}>{([5, 10] as const).map((n) => <button key={n} className={`btn sm ${size === n ? '' : 'sec'}`} disabled={!can(n)} onClick={() => { setSize(n); setSel([]); }}>{n}v{n}</button>)}</div>
        <div className="cw-str"><Crest id={d.myClan?.crest} size={36} /><div className="sp"><b>{d.myClan?.name}</b><small className="mut">{L('Seçilen kadro', 'Roster')}: {pick.length}/{size}</small></div><div className="cw-pw"><b>{avg(pick)}</b><small className="mut">{L('Takım gücü', 'Power')}</small></div></div>
        <div className="cw-pl">{mem.filter((m) => free.includes(m.userId)).sort((a, b) => (ratings[b.userId] || 0) - (ratings[a.userId] || 0)).map((m) => <button key={m.userId} className={`cw-chip${sel.includes(m.userId) ? ' on' : ''}`} onClick={() => toggle(m.userId)}><span>{m.name}</span><b>{ratings[m.userId] ?? '—'}</b></button>)}</div>
        <p className="sm mut">{free.length < 5 ? L('Savaş başlatmak için en az 5 boşta üye gerekir.', 'At least 5 free members needed.') : L('Oyuncu seçmezsen en güçlü boşta üyeler otomatik seçilir.', 'Best free members are auto-picked.')}</p>
        <button className="btn full" disabled={busy || !can(size) || (sel.length !== 0 && sel.length !== size)} onClick={() => run(api('POST', '/api/war/queue', { size, roster: sel.length ? sel : undefined }), L('Rakip aranıyor; oyunu kapatsan da arama sürer.', 'Searching…'))}><Ic d={P.swords} s={16} /> {L('Savaş Başlat', 'Start war')}</button>
      </div> : <div className="card"><p className="sm mut">{L('Yalnız başkan ve yardımcılar savaş başlatabilir.', 'Leaders only.')}</p></div>}
      {queues.length > 0 && <div className="cw-card"><b>{L('Rakip aranıyor', 'Searching')}</b>{queues.map((q: any) => <div key={q.id} className="cw-q"><span className="sp"><b>{q.id} · {q.size}v{q.size}</b><br /><small className="mut">{L('Güç', 'Power')} {avg(q.roster)}</small></span><Tag c="y">{L('Aranıyor', 'Searching')}</Tag>{d.canManage && <button className="btn sec sm" onClick={() => run(api('POST', '/api/war/cancel', { id: q.id }), L('Arama iptal edildi.', 'Cancelled.'))}>{L('İptal', 'Cancel')}</button>}</div>)}</div>}
    </>}
    {tab === 'act' && (mineFirst.length ? mineFirst.map((x) => <ActiveCard key={x.id} w={x} me={me} myClan={clan.id} busy={busy} onStart={(id) => run(api('POST', `/api/war/${id}/start`, {}), L('Maç başlatıldı.', 'Started.'))} />) : <div className="card"><p className="sm mut">{L('Aktif savaş yok.', 'No active wars.')}</p></div>)}
    {tab === 'hist' && ((d.history || []).length ? d.history.map((h: any) => { const side = h.b === clan.id ? 'b' : 'a'; const r = h.result; const res = r.winner === 'draw' ? 'd' : r.winner === side ? 'w' : 'l'; const opp = side === 'a' ? h.B : h.A; const mine = side === 'a' ? r.a : r.b, th = side === 'a' ? r.b : r.a;
      return <div key={h.id} className={`cw-card cw-h ${res}`}><div className="row" style={{ alignItems: 'center', gap: 8 }}><Crest id={opp?.crest} size={36} /><div className="sp"><b className="cw-nm">{opp?.name}</b><small className="mut">{dt(h.endAt || h.startAt)} · {h.size}v{h.size}{h.sim ? ` · ${L('Simülasyon', 'Sim')}` : ''}</small></div><div className="cw-res"><b>{mine} – {th}</b><small>{res === 'w' ? L('Galibiyet', 'Win') : res === 'l' ? L('Mağlubiyet', 'Loss') : L('Beraberlik', 'Draw')}</small></div></div>
        <div className="cw-meta"><span>{L('Klan puanı', 'Clan pts')}: +{h.earned?.points ?? 0}</span><span>{L('Ödül', 'Reward')}: {h.earned?.gold ? `${h.earned.gold.toLocaleString('tr-TR')} ${L('altın', 'gold')}` : '—'}</span><button className="btn sec sm" onClick={() => setDet(h)}>{L('Ayrıntıları İncele', 'Details')}</button></div></div>; }) : <div className="card"><p className="sm mut">{L('Henüz tamamlanmış savaş yok.', 'No completed wars yet.')}</p></div>)}
    {tab === 'stats' && <>
      <div className="row" style={{ gap: 6 }}>{([['wk', L('Haftalık', 'Weekly')], ['all', L('Tüm zamanlar', 'All time')]] as const).map(([k, lb]) => <button key={k} className={`btn sm ${per === k ? '' : 'sec'}`} onClick={() => setPer(k)}>{lb}</button>)}</div>
      {st.d ? <div className="cw-stats">{([[L('Toplam savaş', 'Wars'), st.d.total], [L('Galibiyet', 'Wins'), st.d.w], [L('Beraberlik', 'Draws'), st.d.d], [L('Mağlubiyet', 'Losses'), st.d.l], [L('Kazanma oranı', 'Win rate'), `%${st.d.winRate}`], [L('Atılan gol', 'Goals for'), st.d.gf], [L('Yenilen gol', 'Goals against'), st.d.ga], [L('Gol averajı', 'Goal diff'), st.d.diff > 0 ? `+${st.d.diff}` : st.d.diff], [L('Haftalık klan puanı', 'Weekly pts'), st.d.weekPoints], [L('En uzun seri', 'Best streak'), st.d.bestStreak]] as [string, any][]).map(([k, v]) => <div key={k} className="cw-st"><b>{v}</b><small className="mut">{k}</small></div>)}</div> : <Status loading={st.loading} err={st.err} />}
    </>}
    {info && <Info cfg={d.cfg} onClose={() => setInfo(false)} />}{det && <Detail w={det} me={clan.id} onClose={() => setDet(null)} />}
  </div>;
}
