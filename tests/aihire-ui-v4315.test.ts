import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const R = (p: string) => readFileSync(p, 'utf8');
describe('V4.3.15 arayüz bağlantıları', () => {
  const ui = R('web-app/src/screens/clanAiHire.tsx');
  it('onay penceresi metni ve butonlar', () => {
    expect(ui).toContain('Yapay Zekâ Oyuncusu Alımı');
    expect(ui).toContain('Bu oyuncu sistem tarafından yönetilmektedir. Klan savaşlarına otomatik olarak katılabilir ancak galibiyet garantisi yoktur. Haftalık ücreti klan kasasından karşılanacaktır.');
    expect(ui).toContain("'Vazgeç'"); expect(ui).toContain("'Klana Al'"); expect(ui).toContain('confirm: true');
  });
  it('öneri penceresi', () => {
    expect(ui).toContain('Klanını Güçlendirmeye Ne Dersin?'); expect(ui).toContain('Yapay Zekâ Takımlarını İncele'); expect(ui).toContain('Şimdi Değil'); expect(ui).toContain('Bir daha gösterme');
  });
  it('üye menüsü seçenekleri', () => {
    for (const t of ['Oyuncuyu incele', 'Savaş istatistiklerini gör', 'Haftalık maliyetini gör', 'Savaş kadrosuna ekle', 'Klandan çıkar']) expect(ui).toContain(t);
  });
  it('Klan > Üyeler, öneri ve finans bağlı; Klan Dolu korunuyor', () => {
    const c = R('web-app/src/screens/clanCenter.tsx'), v = R('web-app/src/screens/clanv2.tsx');
    expect(c).toContain('<AiHireButton'); expect(c).toContain("can('war')"); expect(c).toContain('<AiMembers');
    expect(v).toContain('<AiSuggest'); expect(v).toContain('<AiFinanceCard');
    expect(R('web-app/src/screens/clanApplyUi.tsx')).toContain('Klan Dolu');
  });
  it('admin paneli kayıtlı', () => {
    const a = R('admin-panel/index.html'), k = R('admin-panel/console.html');
    expect(a).toContain('async aihire(el)'); expect(a).toContain("['aihire','config.read']"); expect(k).toContain('c:aihire'); expect(k).toMatch(/aihire:\[/);
    expect(a).not.toMatch(/<textarea/i);
  });
  it('responsive pencere kuralları', () => {
    const s = R('web-app/src/styles.css'); expect(s).toContain('dvh'); expect(s).toContain('.aih-grid');
  });
});
