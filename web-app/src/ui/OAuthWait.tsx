// V4.3.138: Google/Facebook girişi sürerken tam ekran "Giriş yapılıyor" ekranı (dönen halka + top). Yalnız gösterim; iptal = mevcut cancel bayrağı.
import React from 'react';
export function OAuthWait({ provider, onCancel }: { provider: 'google' | 'facebook'; onCancel: () => void }) {
  const name = provider === 'google' ? 'Google' : 'Facebook';
  return <div className="oaw" role="status" aria-live="polite">
    <div className="oaw-box">
      <div className="oaw-ring"><i /><span aria-hidden>⚽</span></div>
      <h2>Giriş yapılıyor…</h2>
      <p>{name} hesabın doğrulanıyor. Açılan sayfada hesabını seç; bitince oyuna dönünce giriş otomatik tamamlanır.</p>
      <button type="button" className="oaw-x" onClick={onCancel}>Vazgeç</button>
    </div>
  </div>;
}
