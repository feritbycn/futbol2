import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { failSpec, penaltyProductOk, treatOk, meterOk, productApplied } from '../web-app/src/game/resultSpecs';
import { appealSpec } from '../web-app/src/ui/AppealResult';
import { useResult, showResult } from '../web-app/src/game/resultMgr';
describe('V4.3.132 merkezi işlem sonucu penceresi', () => {
  it('tedavi başarılı: önceki/güncel gerçek değerler, forma giyme durumu; sahte "Antrenman uyarısı" yok', () => {
    const a = treatOk({ player: 'Enzo Nicolas', productName: 'Temel Tedavi Paketi' }, 1, 0); expect(a.tone).toBe('success'); expect(a.before!.value).toBe('1 maç'); expect(a.after!.value).toBe('0 maç'); expect(a.status!.text).toContain('forma giymeye hazır'); expect(a.title).toBe('Tedavi Başarılı');
    const b = treatOk({ player: 'X', productName: 'P' }, 5, 3); expect(b.title).toBe('Tedavi Uygulandı'); expect(b.status!.text).toContain('henüz oynayamaz'); expect(b.status!.text).toContain('3');
  });
  it('ceza ürünü uygun değil: gerçek ceza türü ve ürün kapsamı açıklanır; "Ürün hakkınız harcanmadı."', () => {
    const f = failSpec('wrong_kind', { product: 'redReduce', productName: 'Kırmızı Kart İndirimi', player: 'Montserrat Ramirez', penaltyKind: 'fdkLight', left: 2 })!;
    expect(f.tone).toBe('error'); expect(f.rows!.map((r) => r.v)).toEqual(expect.arrayContaining(['FDK cezası', '2 maç', 'Kırmızı Kart İndirimi'])); expect(f.reason!.text).toContain('ikinci sarı veya normal kırmızı'); expect(f.reason!.text).toContain('FDK cezası'); expect(f.spent!.text).toBe('Ürün hakkınız harcanmadı.');
    const y = failSpec('wrong_kind', { product: 'yellowPardon', penaltyKind: 'redNormal' })!; expect(y.reason!.text).toContain('sarı kart birikiminden');
  });
  it('basit/bilinmeyen hata → pencere yok (kısa bildirim); ayrıntılı hatalar → pencere', () => { expect(failSpec('offline')).toBeNull(); expect(failSpec('none_owned')).toBeNull(); expect(failSpec('severe', { player: 'A' })).not.toBeNull(); expect(failSpec('min_reached', { left: 1 })!.tone).toBe('warning'); });
  it('ceza ürünü başarı: önceki→güncel, ceza kalktı/azaldı', () => { expect(penaltyProductOk({ productName: 'Sarı Kart Affı' }, 1, 0).title).toBe('Ceza Kaldırıldı'); const r = penaltyProductOk({ productName: 'Kırmızı Kart İndirimi' }, 3, 2); expect(r.after!.value).toBe('2 maç'); expect(r.status!.text).toContain('azaltıldı'); expect(r.spent!.text).toContain('harcandı'); });
  it('enerji/moral ve productApplied: gerçek before/after; yinelenen işlem (replay) pencere açmaz', () => {
    const m = meterOk({ player: 'A', productName: 'Küçük Enerji Paketi' }, 'fitness', 60, 70); expect(m.before!.value).toBe('60'); expect(m.after!.value).toBe('70');
    expect(productApplied('treatBasic' as any, 'Temel', { name: 'A', injury: { matchesLeft: 2 } }, { ok: true, info: { replay: true } })).toBeNull();
    const t = productApplied('treatBasic' as any, 'Temel', { name: 'A', injury: { matchesLeft: 2 } }, { ok: true, info: { before: 2, after: 1 } })!; expect(t.after!.value).toBe('1 maç');
  });
  it('itiraz: üç sonuç/renk, etki metni ve gerekçeler yalnız gerçek etkenlerden', () => {
    const f = [{ key: 'base', delta: 54 }, { key: 'referee', delta: -4 }, { key: 'history', delta: -9 }, { key: 'timing', delta: 3 }, { key: 'evidence', delta: 0 }];
    const r = appealSpec({ result: 'rejected', before: 3, after: 3, name: 'Carolina Matos', factors: f }); expect(r.tone).toBe('error'); expect(r.status!.text).toBe('Ceza süresi değişmedi'); expect(r.list!.items.map((i) => i.text)).toEqual(expect.arrayContaining(['Hakemin kararını destekleyen değerlendirme', 'Futbolcunun olumsuz disiplin geçmişi', 'Savunma dosyası eklenmedi'])); expect(r.factors!.length).toBe(4);
    const a = appealSpec({ result: 'partial', before: 1, after: 0, name: 'C', factors: f }); expect(a.tone).toBe('warning'); expect(a.status!.text).toBe('Ceza kaldırıldı'); expect(appealSpec({ result: 'accepted', before: 3, after: 1, name: 'C', factors: [] }).status!.text).toBe('Ceza süresi azaltıldı');
  });
  it('yönetici: göster/kapat yalnız durumu değiştirir', () => { showResult({ tone: 'info', title: 'T' }); expect(useResult.getState().cur?.title).toBe('T'); useResult.getState().close(); expect(useResult.getState().cur).toBeNull(); });
  it('tüm ekranlar eski "1 → 0" ham bildirimi yerine merkezi sonucu kullanır', () => {
    for (const f of ['screens/health.tsx', 'screens/lineupFix.tsx', 'screens/fitness.tsx', 'screens/productPanel.tsx', 'screens/discipline.tsx']) expect(readFileSync('web-app/src/' + f, 'utf8')).toMatch(/showResult/);
    expect(readFileSync('web-app/src/App.tsx', 'utf8')).toContain('<ResultHost />');
  });
});
