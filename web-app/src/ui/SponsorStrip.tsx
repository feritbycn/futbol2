import { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import * as SP from '../game/sponsors';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** Aşama 47.5: tek reklam alanı. Sponsor yoksa HİÇBİR alan bırakmaz; görsel yüklenemezse yalnız ad gösterilir; oyun öğelerini kapatmaz (akışta, mutlak konum yok). */
export function SponsorStrip({ slot, compact }: { slot: string; compact?: boolean }) {
  const [, b] = useState(0); const it = SP.pick(slot); const sent = useRef(''); const [bad, setBad] = useState(false);
  useEffect(() => { if (!SP.SP.loaded) void SP.syncSponsors().then(() => b((n) => n + 1)); const i = setInterval(() => b((n) => n + 1), 30_000); return () => clearInterval(i); }, []);
  useEffect(() => { if (it && sent.current !== it.id) { sent.current = it.id; void SP.record(it, slot, 'show'); } }, [it?.id]);
  if (!it) return null; const img = !bad && (it.adImg || it.logo);
  return <div className="card sp-strip" role="complementary" aria-label={L('Sponsor', 'Sponsor')} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: compact ? '4px 8px' : '6px 10px', minHeight: compact ? 32 : 44 }}>{img ? <img src={SP.imgUrl(it.adImg || it.logo)} alt={it.sponsor} onError={() => setBad(true)} style={{ maxHeight: compact ? 24 : 36, maxWidth: 140, objectFit: 'contain' }} /> : null}<span className="sm" style={{ flex: 1 }}><small className="mut">{L('Sponsor', 'Sponsor')}</small> <b>{it.sponsor}</b>{it.slogan ? <small className="mut"> · {it.slogan}</small> : null}</span></div>;
}
