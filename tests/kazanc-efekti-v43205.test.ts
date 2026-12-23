import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('V4.3.205 altın/elmas kazanç efekti arka plansız', () => {
  it('tutar kutusunda zemin, çerçeve ve parlama yok; uçan simgeler ve tutar duruyor', () => {
    const c = readFileSync('web-app/src/styles.css', 'utf8'), u = readFileSync('web-app/src/ui/FeedbackUi.tsx', 'utf8'); const box = c.match(/\.fbx-box\{[^}]*\}/)![0];
    expect(box).toContain('background:none'); expect(box).toContain('border:0'); expect(c + u).not.toContain('fbx-glow'); expect(u).toContain('fbx-coin'); expect(u).toContain('fbx-amt');
  });
});
