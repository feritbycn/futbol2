import React from 'react';
// V4.0.5 — Premium menajer profili: kimlik/kariyer özeti • ücretli özelleştirme • tuttuğum takım + canlı skor tercihleri.
// Logo katalogları ana sayfada AÇIK DURMAZ; "Değiştir" ile kompakt, kaydırılabilir seçim penceresi açılır. Fiyatlar sunucudan (admin) gelir.
import { getSess } from '../game/online';
import { FxName, FxTag } from '../ui/FxName';
import { RoleTag } from '../ui/RoleTag';
import { usePlayerId, copyText } from '../game/playerId';
import { useEffect, useMemo, useRef, useState } from 'react';
import { teamLogoPath, COUNTRIES, leagueName, xpForNextLevel } from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import { raise } from '../game/alerts';
import { Page } from './main';
import { GIcon } from '../ui/GIcon';
import * as OC from '../game/oauthClient';
import * as CSV from '../game/cloudsave';
import { getSess as getSession, setSess as setSession } from '../game/online';
import { Modal, Emblem, Avatar, AVATARS, TEAM_LOGOS, SL_LOGOS, ALL_LOGOS, asset, Icon, UserName, Tag } from '../ui/common';
import { usePrices, loadPrices, priceOf, isFirst, validateName, checkNameOnline, commitServer, applyLocal, SHORT_RE, newOpId, type Kind, type Prices } from '../game/profileFees';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const num = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : undefined);
const country = (cc: string) => { const c = COUNTRIES.find((x) => x.cc === cc); return c ? (getLang() === 'tr' ? c.tr : c.en) : cc; };
const KIND_TXT: Record<Kind, [string, string]> = { managerName: ['Menajer adı', 'Manager name'], avatar: ['Profil logosu', 'Profile logo'], clubName: ['Kulüp adı', 'Club name'], teamLogo: ['Takım simgesi', 'Team crest'] };
const ERR_TXT: Record<string, [string, string]> = { club_name_taken: ['Bu takım adı kullanılıyor.', 'This team name is taken.'], username_taken: ['Bu ad başka bir hesapta kullanılıyor.', 'This name is already taken.'], bad_format: ['Ad biçimi uygun değil.', 'Invalid name format.'], banned_word: ['Bu ad kullanılamaz (yasak kelime).', 'This name is not allowed.'], same_value: ['Aynı değer seçildi; değişiklik yapılmadı, ücret alınmadı.', 'Same value; nothing changed, no charge.'], not_found: ['Hesap bulunamadı.', 'Account not found.'], noMoney: ['Yetersiz bakiye.', 'Insufficient balance.'] };
const errText = (e: string) => { const m = ERR_TXT[e]; return m ? L(m[0], m[1]) : L('İşlem tamamlanamadı. Hiçbir şey değişmedi, ücret alınmadı.', 'The action could not be completed. Nothing changed and you were not charged.'); };

/** Onay penceresi çekirdeği: önizleme + bakiye + ücret + işlem sonrası bakiye. Fiyat sunucuda doğrulanır; değiştiyse yeni fiyat gösterilip yeniden onay istenir. */
function ChangeModal({ kind, onClose }: { kind: Kind; onClose: () => void }) {
  const s = useStore((x) => x.save)!; const mut = useStore((x) => x.mutate); const prices = usePrices((x) => x.p); const opId = useRef(newOpId());
  const isName = kind === 'managerName' || kind === 'clubName'; const cur = kind === 'managerName' ? s.username : kind === 'clubName' ? s.club.name : kind === 'avatar' ? s.avatar || '' : s.club.logo || '';
  const [val, setVal] = useState(isName ? cur : ''); const [tag, setTag] = useState(kind === 'clubName' ? String(s.club.short || '') : ''); const tagOk = kind !== 'clubName' || SHORT_RE.test(tag.trim()); const [busy, setBusy] = useState(false); const [note, setNote] = useState(''); const [srv, setSrv] = useState<{ ok: boolean; err?: string }>({ ok: true }); const [shown, setShown] = useState<Prices>(prices); const price = priceOf(s, kind, shown); const first = isFirst(s, kind) && price === 0;
  useEffect(() => { void loadPrices().then(setShown); }, []);
  const fmtV = validateName as any; const local = isName ? (fmtV(kind as any, val, cur) as 'ok' | 'same' | 'format') : (val && val === cur ? 'same' : val ? 'ok' : 'none');
  useEffect(() => { setSrv({ ok: true }); if (!isName || local !== 'ok') return; const t = setTimeout(async () => setSrv(await checkNameOnline(kind as any, val.normalize('NFKC').trim().replace(/\s+/g, ' '))), 350); return () => clearTimeout(t); }, [val]); // eslint-disable-line
  const enough = s.money >= price; const after = s.money - price; const canGo = local === 'ok' && srv.ok && enough && !busy && tagOk;
  const msg = isName ? (local === 'format' ? L(kind === 'managerName' ? '3-16 karakter; harf, rakam, _ ve . kullanılabilir.' : '3-24 karakter; harf, rakam, boşluk . \' - kullanılabilir.', kind === 'managerName' ? '3-16 chars: letters, digits, _ and .' : '3-24 chars: letters, digits, space . \' -') : local === 'same' ? L('Mevcut adla aynı; değişiklik sayılmaz.', 'Same as current; not a change.') : !srv.ok ? errText(srv.err || '') : local === 'ok' ? L('✓ Uygun', '✓ Available') : '') : val === cur && val ? L('Zaten kullanılıyor.', 'Already in use.') : '';
  const confirm = async () => {
    if (!canGo) return; setBusy(true);
    try {
      const value = isName ? val.normalize('NFKC').trim().replace(/\s+/g, ' ') : val; const r = await commitServer(s, kind, value, price, shown.version, opId.current);
      if (!r.ok) { if (r.err === 'price_changed' && r.prices) { const p = { ...(r.prices as Prices) }; usePrices.setState({ p }); setShown(p); setNote(L('Fiyat güncellendi. Yeni ücreti kontrol edip tekrar onaylayın.', 'The price was updated. Review the new price and confirm again.')); return; } raise({ key: `pf:err:${kind}`, sev: 'blocking', cat: 'general', title: L('İşlem tamamlanamadı', 'Action failed'), msg: errText(r.err) }); return; }
      if (r.price !== price && r.price > s.money) { raise({ key: 'pf:bal', sev: 'blocking', cat: 'balance', title: L('Yetersiz bakiye', 'Insufficient balance'), msg: L('Güncel ücret için bakiyeniz yetersiz. Değişiklik uygulanmadı.', 'Your balance is insufficient for the current price. Nothing was applied.') }); return; }
      let ok = false; mut((x: G.Save) => { ok = applyLocal(x, kind, value, r.price, opId.current, kind === 'clubName' ? tag.trim() : undefined).ok; });
      if (ok) { raise({ key: `pf:ok:${opId.current}`, sev: 'info', cat: 'general', tone: 'green', title: L('Değişiklik uygulandı', 'Change applied'), msg: L(`${KIND_TXT[kind][0]} güncellendi${r.price ? ` • ${num(r.price)} Altın düşüldü` : ' • ücretsiz'}.`, `${KIND_TXT[kind][1]} updated${r.price ? ` • ${num(r.price)} Altın spent` : ' • free'}.`) }); onClose(); }
      else raise({ key: 'pf:bal2', sev: 'blocking', cat: 'balance', title: L('Yetersiz bakiye', 'Insufficient balance'), msg: L('Bakiyeniz yetersiz; değişiklik uygulanmadı.', 'Insufficient balance; nothing applied.') });
    } finally { setBusy(false); }
  };
  const list = kind === 'avatar' ? AVATARS : ALL_LOGOS; const imgOf = (id: string) => kind === 'avatar' ? `avatars/${id}.png` : teamLogoPath(id);
  const prev = () => kind === 'avatar' ? <Avatar id={val || cur} size={64} /> : kind === 'teamLogo' ? <Emblem club={{ ...s.club, logo: val || cur }} size={64} /> : null;
  return <Modal onClose={busy ? () => undefined : onClose}><div className="pf-mod">
    <h3 style={{ margin: 0 }}>{L(KIND_TXT[kind][0], KIND_TXT[kind][1])} {L('Değiştir', 'Change')}</h3>{price > 0 && <p className="sm" style={{ margin: 0 }}>{kind === 'teamLogo' ? L(`Takım simgeni değiştirmek için hesabından ${num(price)} Altın düşülecektir. İşlemi onaylıyor musun?`, `${num(price)} Altın will be deducted to change your crest. Do you confirm?`) : L(`${KIND_TXT[kind][0]} değiştirmek için hesabından ${num(price)} Altın düşülecektir. İşlemi onaylıyor musun?`, `${num(price)} Altın will be deducted. Do you confirm?`)}</p>}
    {isName ? <><div className="pf-ab"><div><small className="mut">{L('Eski ad', 'Old name')}</small><b>{cur}</b></div><span>→</span><div><small className="mut">{L('Yeni ad', 'New name')}</small><b>{val.trim() || '—'}</b></div></div>
      <input className="inp" value={val} onChange={(e) => setVal(e.target.value)} maxLength={kind === 'managerName' ? 16 : 24} autoFocus aria-label={L('Yeni ad', 'New name')} style={{ minHeight: 44 }} /><div className="sm" style={{ minHeight: 18, color: local === 'ok' && srv.ok ? '#4cc38a' : '#ff8b84' }}>{msg}</div>{kind === 'clubName' && <><small className="mut">{L('Kısa ad (etiket, 2-4 harf/rakam) — ek ücret yok', 'Short tag (2-4 letters/digits) — no extra fee')}</small><input className="inp" value={tag} onChange={(e) => setTag(e.target.value.toUpperCase().slice(0, 4))} maxLength={4} aria-label={L('Kısa ad', 'Short tag')} style={{ minHeight: 44 }} />{!tagOk && <div className="sm" style={{ color: '#ff8b84' }}>{L('Kısa ad 2-4 harf veya rakam olmalı.', 'Tag must be 2-4 letters or digits.')}</div>}</>}</>
      : <><div className="row" style={{ gap: 10, alignItems: 'center' }}>{prev()}<div className="sp"><small className="mut">{L('Seçili', 'Selected')}</small><div><b>{list.find(([k]) => k === (val || cur))?.[1]}</b></div>{kind === 'avatar' || kind === 'teamLogo' ? <small className="mut">{L('Seçmek ücret düşürmez; yalnız onayda uygulanır.', 'Picking is free; the charge applies on confirm.')}</small> : null}</div></div>
        <div className="pf-lg" role="listbox" aria-label={L('Logo seç', 'Choose logo')}>{list.map(([id, nm], ix) => <React.Fragment key={id}>{kind === 'teamLogo' && ix === TEAM_LOGOS.length && <div className="pf-cat" style={{ gridColumn: '1 / -1' }}><small className="mut">{L('Takım renklerinden ilham alan armalar', 'Crests inspired by team colors')}</small></div>} <button role="option" aria-selected={val === id} className={`${id === cur ? 'cur' : ''}${val === id ? ' sel' : ''}`} onClick={() => setVal(id)} title={nm}><img src={asset(imgOf(id))} alt={nm} loading="lazy" /><small>{nm}</small>{id === cur && <i className="pf-cur"><Icon name="check" size={10} /></i>}</button></React.Fragment>)}</div>
        {val === cur && val && <div className="sm mut">{L('Mevcut logo seçili; farklı bir logo seçin.', 'Current logo selected; pick a different one.')}</div>}</>}
    <div className="pf-bal"><div><small className="mut">{L('Mevcut bakiye', 'Balance')}</small><b>{num(s.money)} Altın</b></div><div><small className="mut">{L('Ücret', 'Price')}</small><b style={{ color: '#f6c647' }}>{first ? L('Ücretsiz (ilk seçim)', 'Free (first pick)') : price ? `${num(price)} Altın` : L('Ücretsiz', 'Free')}</b></div><div><small className="mut">{L('İşlem sonrası', 'After')}</small><b style={{ color: enough ? undefined : '#ff8b84' }}>{num(after)} Altın</b></div></div>
    {note && <div className="sm" style={{ color: '#f59e0b' }}>{note}</div>}{!enough && <div className="sm" style={{ color: '#ff8b84' }}>{L('Bakiyeniz yetersiz.', 'Your balance is insufficient.')}</div>}
    <div className="row" style={{ gap: 8 }}><button className="btn sec sp" onClick={onClose} disabled={busy}>{L('Vazgeç', 'Cancel')}</button><button className="btn sp" onClick={confirm} disabled={!canGo || (!isName && (!val || val === cur))} title={!canGo ? (msg || L('Koşullar sağlanmadı', 'Not eligible')) : undefined}>{price > 0 ? L(`${num(price)} Altın Öde ve Değiştir`, `Pay ${num(price)} Altın & Change`) : L('Onayla', 'Confirm')}</button></div>
  </div></Modal>;
}

function History({ onClose }: { onClose: () => void }) {
  const s = useStore((x) => x.save)!; const h: any[] = (s as any).profileHist || [];
  return <Modal onClose={onClose}><div className="pf-mod"><h3 style={{ margin: 0 }}>{L('Özelleştirme geçmişi', 'Customization history')}</h3><p className="sm mut" style={{ margin: 0 }}>{L('Yalnız sen görürsün.', 'Only you can see this.')}</p>
    <div className="pf-hist">{h.length === 0 ? <div className="sm mut">{L('Henüz değişiklik yok.', 'No changes yet.')}</div> : h.map((x) => <div key={x.id} className="sm"><b>{L(KIND_TXT[x.kind as Kind][0], KIND_TXT[x.kind as Kind][1])}</b>: {x.from || '—'} → {x.to} • {x.price ? num(x.price) : L('ücretsiz', 'free')} • {new Date(x.at).toLocaleDateString(getLang() === 'tr' ? 'tr-TR' : undefined)}</div>)}</div>
    <button className="btn sec" onClick={onClose}>{L('Kapat', 'Close')}</button></div></Modal>;
}

/** V4.3.13: Hesap ve Güvenlik kartı — mevcut giriş sistemini kullanır (ikinci hesap sistemi yok); durum sunucu oturumundan okunur. */
function AccountSecurity() {
  const go = useStore((x) => x.go), notify = useStore((x) => x.notify); const [ids, setIds] = useState<Awaited<ReturnType<typeof OC.identities>>>(null); const [asking, setAsking] = useState(false); const [busy, setBusy] = useState(false); const [tick, setTick] = useState(0);
  const sess = getSession(); useEffect(() => { let on = true; void OC.identities().then((x) => { if (on) setIds(x); }); const i = setInterval(() => setTick((t) => t + 1), 15000); return () => { on = false; clearInterval(i); }; }, [tick, sess?.token]);
  const linked = !!sess && !!ids && (ids.summary.guest === false || ids.identities.length > 0); const mask = (e?: string) => (e ? e.replace(/^(.{2}).*(@.*)$/, '$1***$2') : '');
  const logout = async () => { setBusy(true); try { await CSV.cloudPush(CSV.knownRev(), false); } catch { /* yedek başarısızsa yerel kayıt zaten cihazda */ } setSession(null); setBusy(false); setAsking(false); notify(L('Çıkış yapıldı. İlerlemen hesabında ve bu cihazda saklanıyor.', 'Signed out. Your progress is kept.')); };
  const PN: Record<string, string> = { google: 'Google', facebook: 'Facebook' };
  return <section className="pf-c pf-sec" aria-label={L('Hesap ve Güvenlik', 'Account & Security')}><h3 className="pf-h"><GIcon n="shield" size={18} /> {L('Hesap ve Güvenlik', 'Account & Security')}</h3>
    {!linked ? <><div className="pf-sc warn"><span className="pf-sh off"><GIcon n="shield" size={26} /></span><div><b>{L('Misafir hesabı', 'Guest account')}</b><small className="mut" style={{ display: 'block' }}>{L('Hesap bağlı değil. Telefon değiştirirsen veya oyunu silersen ilerlemeni kaybedebilirsin.', 'Account is not linked. You may lose progress if you change phones.')}</small></div></div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button className="btn" onClick={() => go('account')}>{L('Giriş Yap', 'Sign in')}</button><button className="btn sec" onClick={() => go('account')}>{L('Hesap Oluştur', 'Create account')}</button></div>
      <p className="sm mut" style={{ margin: '6px 0 0' }}>{L('Mevcut ilerlemen (takım, altın/elmas, futbolcular, XP, klan, başarılar, arkadaşlar) hesabına bağlanırken korunur; başka bir hesapla izinsiz birleştirme yapılmaz.', 'Your progress is kept when linking; nothing is merged without your choice.')}</p></>
    : <><div className="pf-sc ok"><span className="pf-sh on"><GIcon n="shield" size={26} /></span><div><b>{L('Giriş yapıldı', 'Signed in')}</b><small className="mut" style={{ display: 'block' }}>{L('Hesap bağlantısı doğrulandı', 'Account link verified')}{ids!.identities.length ? ' · ' + ids!.identities.map((i) => `${PN[i.provider] || i.provider}${i.email ? ' (' + mask(i.email) + ')' : ''}`).join(', ') : ''}</small></div></div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button className="btn sec" onClick={() => go('account')}>{L('Hesap Ayarları', 'Account settings')}</button><button className="btn sec" disabled={busy} onClick={() => setAsking(true)}>{L('Çıkış Yap', 'Sign out')}</button></div></>}
    {asking && <Modal onClose={() => setAsking(false)}><h3>{L('Çıkış yapılsın mı?', 'Sign out?')}</h3><p className="sm">{L('Çıkış yapmadan önce ilerlemen buluta yedeklenir. Tekrar giriş yaptığında kaldığın yerden devam edersin.', 'Your progress is backed up first. Sign in again to continue.')}</p><div className="row" style={{ gap: 8 }}><button className="btn sec" onClick={() => setAsking(false)}>{L('Vazgeç', 'Cancel')}</button><button className="btn" disabled={busy} onClick={() => void logout()}>{busy ? '…' : L('Çıkış Yap', 'Sign out')}</button></div></Modal>}
  </section>;
}
export function ProfileScreen() { const pid = usePlayerId();
  const s = useStore((x) => x.save)!; const go = useStore((x) => x.go); const prices = usePrices((x) => x.p); const [kind, setKind] = useState<Kind | null>(null); const [hist, setHist] = useState(false);
  useEffect(() => { void loadPrices(); }, []);
  const st = s.stats; const lg = G.leagueOf(s.leagueId); const need = useMemo(() => { try { return xpForNextLevel(s.managerLevel); } catch { return 0; } }, [s.managerLevel]);
  const rate = st.played ? Math.round((st.won / st.played) * 100) : 0; const noData = st.played === 0;
  const Row = ({ k, label, value, icon }: { k: Kind; label: string; value: string; icon: React.ReactNode }) => { const p = priceOf(s, k, prices); return <button className="pf-row" onClick={() => setKind(k)}><span className="pf-ic">{icon}</span><span className="sp"><b>{label}</b><small className="mut" style={{ display: 'block' }}>{value}</small></span><span className="pf-pr">{p === 0 ? L('Ücretsiz', 'Free') : `${num(p)} Altın`}</span><span aria-hidden>›</span></button>; };
  return <Page title={L('Menajer Profili', 'Manager Profile')} back><div className="pf">
    <section className="pf-c pf-id" aria-label={L('Kimlik', 'Identity')}>
      <div className="pf-who"><Emblem club={s.club} size={64} /><div className="sp"><div className="pf-role"><RoleTag uid={getSess()?.id} size="lg" /></div><b className="pf-nm"><FxName kind="user" id={getSess()?.id} badge={false}>{s.club.name}</FxName>{s.clan && <small style={{ display: 'block', fontWeight: 400 }}><FxTag id={Number(s.clan.id) || null} tag={(s.clan as any).tag} /> <FxName kind="clan" id={Number(s.clan.id) || null} icon={false}>{s.clan.name}</FxName></small>}</b> {s.guest && <Tag>{L('Misafir', 'Guest')}</Tag>}
        <div className="sm mut">{L('Menajer seviyesi', 'Manager level')} {s.managerLevel}</div><div className="sm mut">{country(s.club.country)} • {leagueName(lg, getLang())}</div></div></div>
      {need > 0 && <div className="pf-xp" title={`${num(s.xp)} / ${num(need)} XP`}><i style={{ width: `${Math.min(100, Math.round((s.xp / need) * 100))}%` }} /><small>{num(s.xp)} / {num(need)} XP</small></div>}
      <div className="pf-st"><div><b>{noData ? '—' : st.played}</b><small>{L('Toplam maç', 'Matches')}</small></div><div><b>{noData ? '—' : `${st.won}-${st.drawn}-${st.lost}`}</b><small>{L('G-B-M', 'W-D-L')}</small></div><div><b>{noData ? '—' : `%${rate}`}</b><small>{L('Kazanma oranı', 'Win rate')}</small></div><div><b>{s.trophies}</b><small>{L('Kupa', 'Trophies')}</small></div></div>
      <div className="sm mut">{L('Klan', 'Clan')}: {s.clan ? `${s.clan.name} [${s.clan.tag}]` : L('Klan yok', 'No clan')} • {L('Hesap tarihi', 'Joined')}: {new Date(s.createdAt).toLocaleDateString(getLang() === 'tr' ? 'tr-TR' : undefined)} </div>
      <div className="pf-pid" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><span className="sm mut">{L('Oyuncu ID', 'Player ID')}:</span><b className="gold" style={{ letterSpacing: 1, userSelect: 'all' }}>{pid || '…'}</b><button className="btn sec sm" style={{ minHeight: 36 }} disabled={!pid} title={pid ? '' : L('Kimlik sunucudan alınıyor; çevrimiçi hesap gerekir', 'Fetching from server; online account required')} onClick={async () => { const ok = await copyText(pid); useStore.getState().notify(ok ? L('Oyuncu ID kopyalandı', 'Player ID copied') : L('Kopyalanamadı', 'Copy failed')); }}>{L('Kopyala', 'Copy')}</button></div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><button className="btn sec sm" onClick={() => go('managerCareer')}>{L('Kariyer geçmişi', 'Career history')}</button><button className="btn sec sm" onClick={() => go('achievements')}>{L('Başarımlar', 'Achievements')}</button><button className="btn sec sm" onClick={() => setHist(true)}>{L('Özelleştirme geçmişi', 'Change history')}</button></div>
    </section>
    <section className="pf-c pf-cu" aria-label={L('Özelleştirme', 'Customization')}><h3 className="pf-h">{L('Profil Özelleştirme', 'Customization')}</h3>
      <Row k="clubName" label={L('Kulüp adı', 'Club name')} value={s.club.name} icon={<Icon name="pen" size={18} />} />
      <Row k="teamLogo" label={L('Takım simgesi', 'Team crest')} value={ALL_LOGOS.find(([k]) => k === s.club.logo)?.[1] || L('Varsayılan', 'Default')} icon={<Emblem club={s.club} size={26} />} />
      <p className="sm mut" style={{ margin: '6px 2px 0' }}>{L('Ücretler oyun altınıyla alınır; onayınızdan önce hiçbir şey düşülmez. İlk logo seçimi ücretsizdir. Aynı değeri seçmek ücret doğurmaz.', 'Prices are paid in in-game Altın (not real money); nothing is charged before you confirm. The first logo pick is free. Re-picking the same value costs nothing.')}</p>
      <div className="pf-money">{L('Bakiye', 'Balance')}: <b>{num(s.money)} Altın</b></div>
    </section>
    <AccountSecurity />
    {kind && <ChangeModal kind={kind} onClose={() => setKind(null)} />}{hist && <History onClose={() => setHist(false)} />}
  </div></Page>;
}
