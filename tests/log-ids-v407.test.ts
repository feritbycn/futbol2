import { describe, it, expect } from 'vitest';
import { enrichRow, istDate, istRange, stripRaw, explainEco, type Explained } from '../server/src/logExplain';
const mkRow = (at: number, uid = 7) => { const x = explainEco({ k: 'money', d: -500, from: 1000, to: 500, src: 'Paket', at }, 0); return { at, uid, cat: 'para', title: 't', ex: { eventId: `eco:${uid}:${at}:money:-500`, type: x.type, actor: 'system', action: x.action, note: x.note, outcome: x.outcome, tech: { ip: '1.2.3.4' }, before: 1000, after: 500, correlationId: null, searchText: '' } as Explained }; };
describe('Aşama 15: log kimlikleri, filtre alanları, ham veri izni', () => {
  it('İstanbul tarihi: 22:30 UTC ertesi gün sayılır; aralık sınırları UTC+3', () => { expect(istDate(Date.parse('2026-12-15T21:30:00Z'))).toBe('2026-12-16'); expect(istDate(Date.parse('2026-12-15T20:59:00Z'))).toBe('2026-12-15'); const r = istRange('2026-12-16', '2026-12-16'); expect(r.from).toBe(Date.parse('2026-12-15T21:00:00Z')); expect(r.to).toBe(Date.parse('2026-12-16T20:59:59.999Z')); expect(istRange('bozuk', undefined)).toEqual({ from: undefined, to: undefined }); });
  it('zenginleştirme: işlem ID, korelasyon ID (aynı oyuncu+saniye), kaynak, para birimi, aktör rolü', () => {
    const a = mkRow(1_700_000_000_100), b = mkRow(1_700_000_000_900), c = mkRow(1_700_000_005_000); [a, b, c].forEach(enrichRow);
    expect(a.ex.transactionId).toBe(a.ex.eventId); expect(a.ex.correlationId).toBe(b.ex.correlationId); expect(a.ex.correlationId).not.toBe(c.ex.correlationId); expect(a.ex.source).toBe('Paket'); expect(a.ex.currency).toBe('Altın'); expect(a.ex.actorRole).toBe('Sistem'); expect(a.ex.istDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('ham veri: izinsiz görünümde IP / önce-sonra / teknik ayrıntı yok; var olan işaret rawHidden', () => { const r = mkRow(1_700_000_000_100); enrichRow(r); const s: any = stripRaw(r); expect(s.ex.before).toBeUndefined(); expect(s.ex.after).toBeUndefined(); expect(s.ex.tech.ip).toBeUndefined(); expect(s.ex.rawHidden).toBe(true); expect(s.ex.action).toBe(r.ex.action); });
});
import { permFor } from '../server/src/adminAuth';
describe('ham log izni', () => { it('/admin/ops/logs/raw audit.read ister; normal /logs users.read', () => { expect(permFor('GET', '/admin/ops/logs/raw')).toBe('audit.read'); expect(permFor('GET', '/admin/ops/logs')).toBe('users.read'); }); });
