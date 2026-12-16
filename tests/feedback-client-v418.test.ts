import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { mkSave } from './simlib';

const calls: { m: string; p: string; b?: any }[] = []; let pending: any[] = [];
vi.mock('../web-app/src/game/online', () => ({
  getSess: () => ({ token: 't', id: 1, username: 'u', url: 'x' }),
  api: async (m: string, p: string, b?: any) => { calls.push({ m, p, b }); if (p === '/api/feedback/rewards') return { ok: true, status: 200, data: { pending, history: [], all: pending } }; if (p === '/api/feedback/ack') return { ok: true, status: 200, data: { ok: true } }; return { ok: true, status: 200, data: {} }; },
}));
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('Aşama 88 istemci', () => {
  beforeEach(() => { calls.length = 0; pending = []; });
  it('ödül bakiyeye BİR kez eklenir: aynı ödül tekrar listelense de çift eklenmez; ack her seferinde gider; açılır pencere kuyruğa girer', async () => {
    const { useStore } = await import('../web-app/src/game/store'); const F = await import('../web-app/src/game/feedback');
    const s: any = mkSave('M-TR-4'); s.money = 1000; s.diamonds = 5; useStore.getState().setSave(s); const m0 = (useStore.getState().save as any).money, d0 = (useStore.getState().save as any).diamonds;
    pending = [{ id: 'FBx1', gold: 15000, dia: 2, title: 'Maç donması', cat: 'bug' }];
    expect(await F.claimRewards()).toBe(1); let v: any = useStore.getState().save; expect(v.money).toBe(m0 + 15000); expect(v.diamonds).toBe(d0 + 2); expect(F.useFb.getState().popup).toMatchObject({ gold: 15000, dia: 2 });
    expect(calls.some((c) => c.p === '/api/feedback/ack' && c.b.ids[0] === 'FBx1')).toBe(true);
    calls.length = 0; expect(await F.claimRewards()).toBe(0); v = useStore.getState().save; expect(v.money).toBe(m0 + 15000); expect(v.diamonds).toBe(d0 + 2); expect(calls.some((c) => c.p === '/api/feedback/ack')).toBe(true);
    pending = [{ id: 'FBx2', gold: 5000, dia: 0, title: 'Öneri', cat: 'feature' }]; expect(await F.claimRewards()).toBe(1); expect((useStore.getState().save as any).money).toBe(m0 + 20000); expect(F.useFb.getState().queue.length).toBe(1);
    F.closePopup(); expect(F.useFb.getState().popup?.gold).toBe(5000);
  });
  it('üst menü: normal oyuncuda Loglar yok, Hata & Öneri var; günlük düğmesi yalnız yetkili ekipte; test/demo modunda da başvuru gönderilebilir', () => {
    const c = rd('web-app/src/ui/common.tsx'); const bar = c.slice(c.indexOf('export function ProfileBar'), c.indexOf('export function TopBar'));
    expect(bar).toContain('<FeedbackButton />'); expect(bar).toContain('<StaffLogButton />'); expect(bar).not.toContain('<ErrLogButton />'); expect(c).toMatch(/function StaffLogButton\(\) \{ const role = useStaff\(\(x\) => x\.me\?\.role\); return role \? <ErrLogButton \/> : null; \}/);
    expect(c).toContain('feedback-emblem.webp'); expect(rd('web-app/src/game/online.ts')).toMatch(/DEMO_OK = [^\n]*support\|feedback\)/);
  });
  it('ekran: başlık/açıklama metinleri, iki kart, ödül üst sınırı sunucudan; hata kodu görünür; ödül ve okunmamış sayaçları', () => {
    const f = rd('web-app/src/screens/feedback.tsx'); for (const t of ['Oyunu geliştir, ödülleri kap!', 'Gerçek hataları bildir, en iyi önerilerini paylaş ve altın ödülleri kazanma fırsatı yakala.', 'Hata Bildir', 'Öneri Gönder', 'Başvurularım', 'Ödül Geçmişim', 'Ödül Kuralları', 'Toplam kazanılan altın', 'Ödüllendirilen katkı', 'Okunmamış cevap', 'Hatayı tekrar oluşturma adımları', 'Hatanın meydana geldiği ekran', 'Önerinin oyuna sağlayacağı fayda']) expect(f).toContain(t);
    expect(f).toContain('caps.bug'); expect(f).toContain('caps.idea'); expect(f).toMatch(/Gönderilemedi \(\$\{c\}\)/); expect(f).not.toMatch(/\bconfirm\(/);
  });
});
