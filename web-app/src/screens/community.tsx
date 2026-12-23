import { useEffect, useState } from 'react';
import * as G from '../game/state';
import * as Cm from '../game/community';
import { api } from '../game/online';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const NAME: Record<string, [string, string, string]> = { instagram: ['Instagram', '#e1306c', 'IG'], x: ['X (Twitter)', '#111', 'X'], telegram: ['Telegram', '#229ed9', 'TG'], discord: ['Discord', '#5865f2', 'DC'], youtube: ['YouTube', '#ff0000', 'YT'] };
export function CommunityScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [d, setD] = useState<any>(null); const [ask, setAsk] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => { void api('GET', s.guest ? '/api/community' : '/api/community/me').then((r) => setD(r.ok ? r.data : { channels: [], gift: null, offline: true })); }, []);
  const claim = async () => { const r = await api<any>('POST', '/api/community/gift'); if (!r.ok) return notify(r.data?.error === 'already_claimed' ? L('Hediye zaten alındı.', 'Already claimed.') : r.data?.error === 'account_required' ? L('Hesap girişi gerekir.', 'Sign-in required.') : L('Şu an alınamıyor.', 'Unavailable.')); const x = mut((y: G.Save) => Cm.applyGift(y, r.data.gift)) as any; if (!x.ok || r.data.gift?.kind !== 'gold') /* altın hediyesi kazanç efektiyle gösterilir */ notify(x.ok ? L('Tanışma hediyesi eklendi', 'Welcome gift added') : L('Hediye zaten uygulanmış.', 'Already applied.')); setD({ ...d, gift: { ...d.gift, claimed: true } }); };
  return <Page title={L('Topluluk Kanallarımız', 'Our Community')} back>
    {!d && <div className="card muted">…</div>}
    {d && d.channels.length === 0 && <div className="card muted">{L('Henüz kanal eklenmedi.', 'No channels yet.')}</div>}
    {d?.channels.filter((c: any) => Cm.safeLink(c.id, c.url)).map((c: any) => { const n = NAME[c.id]; return <button key={c.id} className="card row" style={{ width: '100%', textAlign: 'start', gap: 10 }} onClick={() => setAsk(c)}><span style={{ width: 36, height: 36, borderRadius: 8, background: n?.[1], color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>{n?.[2]}</span><b className="sp">{n?.[0] || c.id}</b><span className="mut">↗</span></button>; })}
    {d?.gift && <div className="card"><b>{L('Tanışma hediyesi', 'Welcome gift')}</b><div className="sm mut">{d.gift.kind === 'gold' ? `${d.gift.amount} ${L('altın', 'gold')}` : L('1 bronz paket', '1 bronze pack')} · {L('Hesap başına bir kez. Takip, üyelik, beğeni ya da sosyal hesap girişi gerekmez.', 'Once per account. No follow, membership, like or social login required.')}</div>
      <button className="btn full" style={{ marginTop: 6 }} disabled={d.gift.claimed || !!(s as any).commGift} onClick={claim}>{d.gift.claimed || (s as any).commGift ? L('Alındı', 'Claimed') : L('Hediyeyi al', 'Claim gift')}</button></div>}
    {ask && <div className="modal" onClick={() => setAsk(null)}><div className="card" onClick={(e) => e.stopPropagation()}><b>{L('Dış bağlantı', 'External link')}</b><p className="sm">{L('Uygulamadan çıkıp şu adrese gidiyorsun:', 'You are leaving the app to:')}<br /><code>{ask.url}</code></p><p className="sm mut">{L('Kullanıcı adı veya parolanı asla paylaşma; oyun senden hiçbir sosyal hesap bilgisi istemez.', 'Never share a username or password; the game never asks for social credentials.')}</p>
      <div className="row" style={{ gap: 8 }}><button className="btn sec" onClick={() => setAsk(null)}>{L('Vazgeç', 'Cancel')}</button><button className="btn" onClick={() => { window.open(ask.url, '_blank', 'noopener,noreferrer'); setAsk(null); }}>{L('Aç', 'Open')}</button></div></div></div>}
  </Page>;
}
