import React from 'react';
import { SupportForm } from './supportForm';
import { Page } from './main';
import { getLang } from '../i18n';

/** Tam ekran yasak ekranı: sebep, süre, destek kimliği, destek talebi (uygulama içi / e-posta / Telegram). */
export function BanScreen() {
  return <div className="app" style={{ minHeight: '100vh', overflowY: 'auto', background: 'radial-gradient(900px 500px at 50% -10%,#2a0b18 0,#0a0f22 60%)' }}><SupportForm banned /></div>;
}

/** Normal oyuncu için destek talebi ekranı (hesap, ödeme, hata). */
export function ContactScreen() { return <Page title={getLang() === 'tr' ? 'Destek talebi' : 'Support request'} back><SupportForm banned={false} /></Page>; }
