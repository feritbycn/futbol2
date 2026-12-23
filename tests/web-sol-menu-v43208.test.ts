import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { stageSize } from '../web-app/src/stage';
describe('V4.3.208 masaüstü tarayıcıda sol menü her pencere boyutunda korunur', () => {
  it('sahne her zaman yatay ve 620 px altında kalır; pencereye sığar', () => {
    for (const [w, h] of [[1280, 600], [1366, 650], [1536, 730], [1920, 950], [1920, 1080], [2503, 1287], [2560, 1440], [3840, 2000], [1000, 1200]]) { const s = stageSize(w, h); expect(s.H, `${w}x${h}`).toBeLessThanOrEqual(620); expect(s.W).toBeGreaterThan(s.H); expect(s.W * s.k).toBeLessThanOrEqual(w + 1); expect(s.H * s.k).toBeLessThanOrEqual(h + 1); }
    expect(stageSize(1920, 950)).toMatchObject({ H: 594 }); // küçük pencerelerde görünüm değişmedi
    expect(readFileSync('web-app/src/styles.css', 'utf8')).toMatch(/orientation:landscape\) and \(max-height:620px\)/);
  });
});
