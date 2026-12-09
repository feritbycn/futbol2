import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
createRoot(document.getElementById('root') as HTMLElement).render(<App />);

// Uygulama arka plandan dönünce WebView yerleşimi bozulabiliyor: kaydırmayı sıfırla, yeniden ölçtür.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  for (const el of [document.documentElement, document.body]) { el.scrollLeft = 0; el.scrollTop = 0; }
  setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
});
