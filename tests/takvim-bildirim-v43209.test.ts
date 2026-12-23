import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { catOf, toastPush, useToasts, ACCENT, DUR, DEDUP_MS } from '../web-app/src/game/toastMgr';
import { raise, ack, nextSoft, nextCritical, toastCatOf, useAlerts, _reset } from '../web-app/src/game/alerts';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const mem = new Map<string, string>(); if (typeof (globalThis as any).localStorage === 'undefined') (globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
describe('V4.3.209 kompakt bildirimler', () => {
  beforeEach(() => { vi.useFakeTimers(); useToasts.getState().clearAll(); _reset(); });
  it('renkler: maç hazır yeşil (hata değil), kupa altın, bilgi mavi, gerçek hata kırmızı', () => {
    for (const m of ['Maç hazır (test yetkisi).', 'Maç hazır.', 'Match ready (test access).', 'Maç gününe gelindi.', 'Sonraki maça geçildi (test yetkisi).', '3 gün ilerledi · Bugün maç günü: önce maçı oyna.']) expect(catOf(m), m).toBe('success');
    for (const m of ['Kupa maçı günü geldi', 'Kupada tur atladın', 'Turnuva kaydı alındı']) expect(catOf(m), m).toBe('cup'); expect(catOf('Rakip aranıyor')).toBe('info');
    for (const m of ['Yetersiz bakiye', 'Sunucuya ulaşılamadı.', 'Yetkin yok', 'Bağlantı hatası', 'Kupa bilgisi alınamadı: bağlantı hatası']) expect(catOf(m), m).toBe('error');
    expect(ACCENT.success).toBe('#37d67a'); expect(ACCENT.cup).toBe('#f3cf6a'); expect(ACCENT.info).toBe('#4aa3ff'); expect(ACCENT.error).toBe('#ff5a5f');
    expect(toastCatOf({ sev: 'blocking', tone: 'red', cat: 'balance' })).toBe('error'); expect(toastCatOf({ sev: 'time', tone: 'gold', cat: 'league' })).toBe('cup'); expect(toastCatOf({ sev: 'info', tone: 'green', cat: 'general' })).toBe('success'); expect(toastCatOf({ sev: 'info', tone: 'blue', cat: 'general' })).toBe('info');
  });
  it('4 sn sonra kapanır; aynı bildirim ekrandayken ve hemen ardından tekrarlanmaz, süresi uzamaz', () => {
    expect(new Set(Object.values(DUR))).toEqual(new Set([4000])); toastPush({ msg: 'Maç hazır.' }); vi.advanceTimersByTime(3000); toastPush({ msg: 'Maç hazır.' }); vi.advanceTimersByTime(999); expect(useToasts.getState().cur).not.toBeNull(); vi.advanceTimersByTime(2); expect(useToasts.getState().cur).toBeNull();
    toastPush({ msg: 'Maç hazır.' }); expect(useToasts.getState().cur).toBeNull(); vi.advanceTimersByTime(DEDUP_MS); toastPush({ msg: 'Maç hazır.' }); expect(useToasts.getState().cur!.title).toBe('MAÇ');
  });
  it('uyarı kuyruğu: kritik olmayan kısa bildirim, kritik olan düğmeli; canlı maçta bekler; gösterilen bilgi tekrar açılmaz', () => {
    raise({ key: 'x1', sev: 'info', cat: 'general', title: 'T', msg: 'm' }); raise({ key: 's1', sev: 'security', cat: 'security', title: 'G', msg: 'g' }); expect(nextSoft({ live: true })).toBeUndefined(); expect(nextSoft()!.key).toBe('x1'); expect(nextCritical()!.key).toBe('s1'); ack(nextSoft()!.id); raise({ key: 'x1', sev: 'info', cat: 'general', title: 'T', msg: 'm' }); expect(nextSoft()).toBeUndefined(); expect(useAlerts.getState().hist.some((h) => h.key === 'x1')).toBe(true);
  });
  it('ekran kararmaz; düğme yalnız kritik kartta; test yetkisi metni yalnız yetkiliye', () => {
    const a = rd('web-app/src/ui/AlertHost.tsx'), c = rd('web-app/src/styles.css'); expect(a).not.toContain('aria-modal'); expect(a).not.toContain('alm-back'); expect(c).toMatch(/\.alm-top\{[^}]*pointer-events:none/); expect(c).not.toContain('.alm-back'); expect(c).toMatch(/\.tst-layer\{[^}]*pointer-events:none/);
    for (const f of ['web-app/src/screens/matchTimeCard.tsx', 'web-app/src/ui/NextCupBar.tsx']) expect(rd(f)).not.toContain('Test yetkin yok'); expect(rd('web-app/src/screens/matchTimeCard.tsx')).toContain("ta.active ? L('Maç hazır (test yetkisi).'");
  });
});
describe('V4.3.209 kariyer takvimi yerleşimi', () => {
  it('ana alanın tamamı, %28/%42/%30, dar yatayda ve dikeyde uyum', () => { const c = rd('web-app/src/styles.css'); expect(c).toMatch(/\.content>\.cc-grid\{grid-column:1\/-1/); expect(c).toContain('grid-template-columns:minmax(0,28fr) minmax(0,42fr) minmax(0,30fr)'); expect(c).toMatch(/orientation:landscape\) and \(max-width:700px\)\{\.cc-grid/); expect(c).toMatch(/orientation:portrait\),\(max-width:520px\)\{\.cc-grid\{grid-template-columns:minmax\(0,1fr\)/); const t = rd('web-app/src/screens/calendar.tsx'); expect(t).toContain('jumpToMatch()'); expect(t).toContain('günlük hak'); });
});
