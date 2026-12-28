import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(p, 'utf8');
it('yönerge ile Altın yüklenince efekt+toast+bildirim; 20 sn kontrol', () => {
  const a = rd('web-app/src/game/adminSync.ts'); expect(a).toContain("announceCredit(dm, dd, 'Yönetim'"); expect(a).toContain('}, 20_000)');
  const f = rd('web-app/src/game/goldFx.ts'); expect(f).not.toContain('st.celebrate('); /* V4.3.237: tek kutlama, kaynak adıyla (gainWatch) */ expect(a).toContain("hintGain('admin'"); expect(f).toContain('st.notify('); expect(f).toContain('NL.addEntry(');
  expect(rd('web-app/src/game/gmInbox.ts')).toContain("announceCredit(gg, 0, 'Pazar'");
});
it('Yeni sezonu başlat düğmesi ekrana yapışık', () => {
  expect(rd('web-app/src/screens/match.tsx')).toContain('<div className="pp-start"><button className="btn full" onClick={begin}>'); expect(rd('web-app/src/styles.css')).toContain('.pp-start{position:sticky;bottom:max(8px,env(safe-area-inset-bottom))');
});
