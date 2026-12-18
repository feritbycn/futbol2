// V4.3.97 — GEÇİCİ yönetim testi: "Şampiyonluk Videosu Testi". Gerçek şampiyonluk oynatıcısının AYNISI kullanılır; hiçbir ödül, kupa, sıralama, istatistik ya da
// tek seferlik kutlama hakkı yazılmaz/harcanmaz (mode:'test' kayıt üretmez). Yetki SUNUCUDA denetlenir; üretimden önce kaldırmak için CHAMP_TEST_ENABLED=false (istemci) /
// CHAMP_TEST=off (sunucu ortam değişkeni) yeterlidir.
import { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api } from '../game/online';
import { useStore } from '../game/store';
import * as CV from '../game/champVideo';
import { Page } from './main';

export function ChampTestScreen() {
  const tr = getLang() !== 'en'; const s = useStore((x) => x.save); const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => { let live = true; if (!CV.CHAMP_TEST_ENABLED) { setOk(false); return; } void api('GET', '/api/roles/champ-test').then((r) => { if (live) setOk(!!r.ok && (r.data as any)?.ok === true); }); return () => { live = false; }; }, []);
  const go = (g: CV.CVGender) => { CV.play({ gender: g, club: String(s?.club?.name || ''), mode: 'test' }); }; // kayıt yazılmaz; bitince/atlanınca bu ekran kalır
  return <Page title={tr ? 'Şampiyonluk Videosu Testi' : 'Champion Video Test'} back>
    {ok === null && <div className="card sm mut">{tr ? 'Yetki sunucudan denetleniyor…' : 'Checking permission…'}</div>}
    {ok === false && <div className="card sm">{tr ? 'Bu bölüm yalnız yetkili yöneticiler içindir (veya kapatılmıştır).' : 'Administrators only (or disabled).'}</div>}
    {ok && <div className="card">
      <p className="sm mut">{tr ? 'Geçici test bölümü. Gerçek şampiyonluk ile aynı oynatıcıyı kullanır; ödül, kupa, istatistik, sıralama ya da tek seferlik kutlama hakkına dokunmaz. Sınırsız tekrar edilebilir. Kulüp adı olarak mevcut kulübün gösterilir:' : 'Temporary test. Uses the real player; never touches rewards, trophies, stats or the one-time entitlement. Shows your current club name:'} <b>{s?.club?.name}</b></p>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <button className="btn" style={{ minHeight: 48 }} onClick={() => go('M')}>{tr ? 'Erkek Şampiyonluk Testi' : 'Male Champion Test'}</button>
        <button className="btn" style={{ minHeight: 48 }} onClick={() => go('F')}>{tr ? 'Kadın Şampiyonluk Testi' : 'Female Champion Test'}</button>
      </div>
    </div>}
  </Page>;
}
