// 27: Oyun içi KURGUSAL karar belgesi (PDF). Sunucuda oluşturulur; Türkçe karakterler için gömülü DejaVu yazı tipi. Gerçek kurum adı/logosu yoktur.
import PDFDocument from 'pdfkit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const FONT = path.resolve(here, '../assets/DejaVuSans.ttf'), BOLD = path.resolve(here, '../assets/DejaVuSans-Bold.ttf');
export interface FdkDoc { no: string; version: number; date: string; org: string; subject: string; cls: string; reason: string; sanction: string; mode: string; appealUntil: string; lang?: 'tr' | 'en'; game?: string }
const cut = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
export function sanitize(d: Partial<FdkDoc>): FdkDoc { return { no: cut(d.no, 40), version: Math.max(1, Math.min(99, Math.floor(Number(d.version) || 1))), date: cut(d.date, 40), org: cut(d.org, 80), subject: cut(d.subject, 80), cls: cut(d.cls, 80), reason: cut(d.reason, 300), sanction: cut(d.sanction, 120), mode: cut(d.mode, 40), appealUntil: cut(d.appealUntil, 40), lang: d.lang === 'en' ? 'en' : 'tr', game: cut(d.game || 'Futbol İmparatorluğu', 40) }; }
export function buildPdf(raw: Partial<FdkDoc>): Promise<Buffer> {
  const d = sanitize(raw); const tr = d.lang !== 'en'; const T = (a: string, b: string) => (tr ? a : b);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 56, info: { Title: `${d.no} v${d.version}`, Author: d.game, Subject: 'In-game fictional document' } }); const chunks: Buffer[] = []; doc.on('data', (c: Buffer) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject);
    doc.registerFont('r', FONT); doc.registerFont('b', BOLD);
    doc.rect(56, 50, 483, 28).fill('#b91c1c'); doc.fillColor('#ffffff').font('b').fontSize(13).text(T('OYUN İÇİ KURGUSAL BELGE', 'IN-GAME FICTIONAL DOCUMENT'), 66, 58, { width: 463, align: 'center' });
    doc.fillColor('#111').font('b').fontSize(16).text(d.game || '', 56, 96); doc.font('r').fontSize(11).fillColor('#444').text(T('Kurgusal Futbol Disiplin Kurulu — karar belgesi', 'Fictional Football Disciplinary Board — decision'), 56, 118);
    doc.moveTo(56, 140).lineTo(539, 140).stroke('#999'); doc.fillColor('#000').fontSize(11);
    // kurgusal arma (basit geometri, gerçek logo yok)
    doc.save().translate(480, 88).path('M0 0 L40 0 L40 28 Q20 46 0 28 Z').fill('#1e3a8a').restore();
    const rows: [string, string][] = [[T('Karar no', 'Decision no'), `${d.no}`], [T('Karar sürümü', 'Version'), `v${d.version}`], [T('Tarih / organizasyon', 'Date / competition'), `${d.date} • ${d.org}`], [T('İlgili', 'Subject'), d.subject], [T('Olay sınıfı', 'Incident class'), d.cls], [T('Gerekçe', 'Reason'), d.reason], [T('Ceza', 'Sanction'), d.sanction], [T('Mevcut cezayla ilişki', 'Relation to existing'), d.mode === 'total' ? T('Toplam ceza (maç içi cezayı kapsar)', 'Total (includes in-match sanction)') : T('Ek ceza', 'Additional')], [T('İtiraz süresi', 'Appeal until'), d.appealUntil]];
    let y = 156; for (const [k, v] of rows) { doc.font('b').text(k, 56, y, { width: 150 }); doc.font('r').text(v, 210, y, { width: 329 }); y = Math.max(doc.y, y + 18) + 6; }
    doc.font('r').fontSize(9).fillColor('#555').text(T('Bu belge yalnızca oyun içindir; gerçek bir kurum, federasyon veya resmî makamla ilgisi yoktur. Kurgusal denge değerleri kullanılmıştır.', 'This document exists only inside the game and has no connection to any real organisation or authority. Fictional balance values are used.'), 56, 760, { width: 483, align: 'center' });
    doc.end();
  });
}
