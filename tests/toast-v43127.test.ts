import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { catOf, useToasts, toastPush, DUR, ACCENT } from '../web-app/src/game/toastMgr';
import { medicalSpec, adIncompleteSpec, tacticSpec } from '../web-app/src/game/toastSpecs';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
describe('V4.3.127 ortak toast sistemi', () => {
  beforeEach(() => { vi.useFakeTimers(); useToasts.getState().clearAll(); });
  it('kategori seçimi: genel çan yok, her tür kendi kategorisinde', () => {
    expect(catOf('Bağlantı hatası')).toBe('error'); expect(catOf('Reklam tamamlanmadı')).toBe('warning'); expect(catOf('Rakip taktik değiştirdi')).toBe('tactic');
    expect(catOf('Tedavi uygulandı')).toBe('medical'); expect(catOf('Transfer teklifi gönderildi')).toBe('transfer'); expect(catOf('Antrenman başladı')).toBe('training');
    expect(catOf('Kırmızı kart cezası')).toBe('discipline'); expect(catOf('Ödül toplandı')).toBe('reward'); expect(catOf('Elmas eklendi')).toBe('diamond'); expect(catOf('Kaydedildi')).toBe('success');
    expect(catOf('Merhaba')).toBe('info'); for (const c of Object.keys(DUR)) expect(ACCENT[c as 'info']).toMatch(/^#/);
    expect(DUR.success).toBe(3000); expect(DUR.tactic).toBe(3000); expect(DUR.warning).toBe(4000); expect(DUR.error).toBe(5000);
  });
  it('aynı olay tekrar eklenmez; aynı anda tek toast; öncelik sırası; süre dolunca sıradaki gelir', () => {
    const S = useToasts.getState(); toastPush({ msg: 'Kaydedildi', key: 'a' }); toastPush({ msg: 'Kaydedildi', key: 'a' }); expect(useToasts.getState().queue.length).toBe(0);
    toastPush({ msg: 'Antrenman başladı', key: 'b' }); toastPush({ msg: 'Bilgi', key: 'c' }); expect(useToasts.getState().cur!.key).toBe('a'); expect(useToasts.getState().queue.length).toBe(2);
    vi.advanceTimersByTime(3000); expect(useToasts.getState().cur!.key).toBe('b'); // eşit öncelikte eski olan önce
    toastPush({ msg: 'Sunucu hatası', key: 'e' }); expect(useToasts.getState().cur!.key).toBe('e'); // hata öne geçer
    vi.advanceTimersByTime(5000); expect(useToasts.getState().cur!.key).toBe('c'); S.clearAll(); expect(useToasts.getState().cur).toBeNull();
  });
  it('hızlı akışta kuyruk sınırlı kalır (maç sırasında boğmaz)', () => { for (let i = 0; i < 30; i++) toastPush({ msg: 'Bilgi ' + i, key: 'k' + i }); expect(useToasts.getState().queue.length).toBeLessThanOrEqual(4); });
  it('maç bitince maça bağlı toast silinir; ekran değişince ekrana bağlı silinir; kapatma işlem sonucu değiştirmez', () => {
    toastPush({ msg: 'x', key: 'z0' }); toastPush({ cat: 'tactic', msg: 'Rakip taktiğini değiştirdi', key: 't', matchId: 'm1' } as any); toastPush({ msg: 'y', key: 'z1', screen: 'chat' });
    useToasts.getState().clearMatch('m1'); expect(useToasts.getState().queue.some((q) => q.matchId === 'm1')).toBe(false);
    useToasts.getState().clearScreen('home'); expect(useToasts.getState().queue.some((q) => q.screen === 'chat')).toBe(false);
    useToasts.getState().clearAll(); toastPush({ cat: 'tactic', msg: 'm', key: 't2', matchId: 'm2' } as any); expect(useToasts.getState().cur!.matchId).toBe('m2'); useToasts.getState().clearMatch('m2'); expect(useToasts.getState().cur).toBeNull();
  });
  it('tıbbi toast: gerçek önce/sonra değerleri, doğru etiket ve birim; uydurma yok', () => {
    expect(medicalSpec('Ali Veli', 1, 0)).toMatchObject({ cat: 'medical', title: 'FUTBOLCU İYİLEŞTİ', msg: 'Ali Veli artık oynayabilir.', value: '1 → 0 maç' });
    expect(medicalSpec('Ali Veli', 4, 3)).toMatchObject({ title: 'TEDAVİ UYGULANDI', msg: 'İyileşme süresi azaltıldı.', value: '4 → 3 maç' });
    expect(medicalSpec('A', 2, 2).cat).toBe('warning'); expect(medicalSpec('A', undefined, 0).value).toBeUndefined(); expect(medicalSpec('A', undefined, 0).title).toBe('TEDAVİ UYGULANDI');
  });
  it('reklam tamamlanmadı: "hakkın korundu" yalnız hak gerçekten tüketilmediyse (no_fill)', () => {
    expect(adIncompleteSpec('health', 'no_fill')).toMatchObject({ cat: 'warning', title: 'REKLAM TAMAMLANMADI', msg: 'Tedavi uygulanmadı, hakkın korundu.' });
    expect(adIncompleteSpec('health', 'offline').msg).toBe('Tedavi uygulanmadı.'); expect(adIncompleteSpec('health', 'offline').msg).not.toContain('korundu');
    const a = rd('web-app/src/screens/adFlow.tsx'); expect(a).toContain("r.err === 'no_fill'"); expect(a).toContain('adIncompleteSpec');
  });
  it('rakip taktik: altın taktik toast, dakika sağda, 3 sn, maça bağlı; yalnız gerçek değişimde ve maç bitmemişken', () => {
    expect(tacticSpec('90+3', 'm1', 's')).toMatchObject({ cat: 'tactic', title: 'TAKTİK DEĞİŞİKLİĞİ', msg: 'Rakip taktiğini değiştirdi', value: "90+3'", dur: 3000, matchId: 'm1' });
    const m = rd('web-app/src/screens/match.tsx'); expect(m).toContain('oppTacRef.current !== oppTacSig'); expect(m).toContain('if (!sv.finished) toastPush(tacticSpec('); expect(m).toContain('clearMatch(sv.id)');
  });
  it('tek ortak bileşen: eski mavi-altın .toast ve genel çan kaldırıldı; App ToastHost kullanır; notify merkezi yöneticiye gider', () => {
    const app = rd('web-app/src/App.tsx'); expect(app).toContain('<ToastHost />'); expect(app).not.toContain('className="toast"');
    const css = rd('web-app/src/styles.css'); expect(css).not.toMatch(/^\.toast\{/m); expect(css).not.toMatch(/^\.ch-toast\{/m); expect(css).toContain('.tst-bar'); expect(css).toContain('@keyframes tstBar');
    const st = rd('web-app/src/game/store.ts'); expect(st).toContain('toastPush({ msg: m })'); expect(rd('web-app/src/ui/Toast.tsx')).not.toContain('🔔');
    expect(rd('web-app/src/ui/MatchToast.tsx')).toContain('--mtd');
  });
});
