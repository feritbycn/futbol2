import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const css = readFileSync('web-app/src/styles.css', 'utf8');
describe('V4.3.230 Takımım futbolcu paneli', () => {
  it('yatay telefonda çentik payı paneli sütunun dışına itmez (kural, eski sabit konumdan sonra gelir)', () => {
    const a = css.indexOf('.team3 .pp{position:fixed'), b = css.indexOf('.content>.team3 .tc-r>.pp{left:auto;right:auto;bottom:auto'); expect(a).toBeGreaterThan(0); expect(b).toBeGreaterThan(a);
  });
  it('penaltı seçicisinin satır kutusu bu panele karışmaz', () => { expect(css.lastIndexOf('.pp .pp-row{min-height:0;padding:0;border:0')).toBeGreaterThan(css.indexOf('.pp-row{display:flex;align-items:center;gap:10px;min-height:92px')); });
});
