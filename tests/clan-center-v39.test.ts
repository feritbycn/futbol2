import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

describe('V3.9 Premium Klan Merkezi (kaynak bağları)', () => {
  const hub = rd('web-app/src/screens/clanv2.tsx'), cc = rd('web-app/src/screens/clanCenter.tsx'), css = rd('web-app/src/styles.css');
  it('8 sekme: Genel Bakış, Üyeler, Savaşlar, Turnuvalar, Sohbet, Haberler, Finans, Yönetim; sekme seçimi ekran bazlı korunur', () => {
    for (const n of ['Genel Bakış', 'Üyeler', 'Savaşlar', 'Turnuvalar', 'Sohbet', 'Haberler', 'Finans', 'Yönetim']) expect(hub).toContain(`'${n}'`);
    expect(hub).toContain('tabState'); expect(hub).toContain("tab === 'wars' &&"); expect(hub).toContain("tab === 'finance' &&");
  });
  it('Efekt test butonu üretimde yok (yalnız DEV); dev düğmesi gerçek sıralamaya yazmaz', () => {
    expect(hub).not.toContain("go('clanTest')"); /* V4.1.7: efekt test düğmesi tamamen kaldırıldı */
  });
  it('Keşfet gerçek sunucu araması kullanır (gecikmeli istek, sayfalama, filtre); sahte klan yok; Başvurularım geri çekme', () => {
    expect(cc).toContain('/api/clans/search'); expect(cc).toContain('setTimeout(() =>'); expect(cc).toContain('/api/clan/applications/mine'); { const ap = rd('web-app/src/screens/clanApplyUi.tsx'); expect(ap).toContain('/api/clan/applications/withdraw'); expect(ap).toContain('lock.current'); }
    expect(cc).toContain('Sıra numarası = genel sıra'); expect(hub).not.toContain('function NoClan');
  });
  it('görselli kartlar: 6 ASCII WebP dosyası var, kartlar tek route\'a gider; ekran PNG\'si gömülmedi', () => {
    for (const f of ['stadium', 'facilities', 'staff', 'sponsors', 'museum', 'war']) expect(existsSync(new URL(`../web-app/public/assets/clan/${f}.webp`, import.meta.url))).toBe(true);
    for (const r of ['clanStadium', 'clanFacilities', 'clanStaff', 'clanSponsors', 'prizes']) expect(cc).toContain(`go('${r}')`); expect(cc).not.toMatch(/\.png/);
    expect(rd('web-app/src/App.tsx')).toContain('clanDiscover: DiscoverScreen');
  });
  it('yerleşim: normal akışta sekme satırı (sticky/negatif margin/absolute yok), landscape ızgarada tam genişlik, reduced-motion', () => {
    const blk = css.slice(css.indexOf('V3.9 Premium Klan Merkezi')); const tabs = blk.match(/\.cl3-tabs\{[^}]*\}/)![0]; expect(tabs).not.toMatch(/sticky|absolute|fixed|margin-top:-/);
    expect(css).toContain('.content>.cl3,.content>.cl3-banner{grid-column:1/-1}'); expect(blk).toContain('prefers-reduced-motion'); expect(blk).toContain('min-width:0');
  });
  it('üyeler: gerçek veri (seviye, heartbeat, katkı), yetkiye göre menü, başkan kendini çıkaramaz; sohbet: delta/scroll koruma, düz metin', () => {
    expect(cc).toContain("/api/clan/contrib?period=all"); expect(cc).toContain('outranks(m)'); expect(cc).toContain('m.userId !== sess?.id'); expect(cc).toContain('atBottom'); expect(cc).toContain('cl3-new'); expect(cc).not.toContain('dangerouslySetInnerHTML');
  });
  it('klan şikâyeti: sebep + açıklama', () => { expect(hub).toContain('Açıklama (isteğe bağlı)'); });
  it('en popüler klanlar şeridi + disiplin: sarı cezaya yalnız sarı af, kırmızıya yalnız kırmızı indirim', () => {
    expect(cc).toContain('EN POPÜLER KLANLAR'); expect(cc).toContain("sort=wins");
    const d = rd('web-app/src/screens/discipline.tsx'); expect(d).toContain("[a.kind === 'yellowAcc' ? 'yellowPardon' : 'redReduce']"); expect(d).not.toContain("(['yellowPardon', 'redReduce'] as S.ProductId[]).filter");
  });
});
