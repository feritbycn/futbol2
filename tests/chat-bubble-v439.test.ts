import { describe, it, expect } from 'vitest';
import { bubbleClass } from '../web-app/src/ui/ChatBubble';
describe('V4.3.9 sohbet balonu öncelikleri', () => {
  it('her yetkili rolü kendi sınıfını alır ve sıralamayı ezer', () => {
    for (const [r, c] of [['founder', 'founder'], ['manager', 'manager'], ['admin', 'admin'], ['mod', 'moderator'], ['support', 'support']]) { const x = bubbleClass(r, 1, 1); expect(x.cls).toBe(`fxb staff ${c}`); expect(x.staff).toBe(true); }
  });
  it('yetkisiz: bireysel sıra klan sırasından önceliklidir', () => { expect(bubbleClass(undefined, 2, 1).cls).toBe('fxb rank-2'); expect(bubbleClass(null, 0, 3).cls).toBe('fxb rank-3'); expect(bubbleClass(undefined, 1, 0).cls).toBe('fxb rank-1'); });
  it('normal oyuncu efekt almaz; bilinmeyen rol yok sayılır', () => { expect(bubbleClass(undefined, 0, 0)).toEqual({ cls: '', staff: false }); expect(bubbleClass('hacker', 0, 0).cls).toBe(''); });
});
