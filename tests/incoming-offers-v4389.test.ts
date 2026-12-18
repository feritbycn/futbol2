import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.89 gelen teklif paneli net anlatım', () => {
  it('başlık, açıklama, rozet, net tutar ve onay metni', () => { const s = readFileSync('web-app/src/screens/gmV2.tsx', 'utf8'); expect(s).toContain('Oyuncularına gelen satın alma teklifleri'); expect(s).toContain('SATIŞ TEKLİFİ'); expect(s).toContain('kulübü bu oyuncunu satın almak istiyor'); expect(s).toContain('Eline geçen'); expect(s).toContain('SATIYORSUN'); expect(s).not.toContain("{L('Kabul', 'Accept')}</button><button className=\"btn sm sec\" onClick={() => mut((x: G.Save) => G.declineOffer"); });
});
