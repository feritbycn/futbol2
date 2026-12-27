import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import express from 'express';
import http from 'node:http';
import * as CV from '../web-app/src/game/champVideo';
import { fitFont, videoRect, coverRect } from '../web-app/src/ui/ChampionVideo';
import { registerRoles } from '../server/src/rolesRoutes';
const rd = (p: string) => readFileSync(p, 'utf8'); const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
const sv = (g: any, lg = 'M-TR-1') => ({ club: { name: 'Yeni FK', gender: g }, leagueId: lg } as any);
beforeEach(() => { CV.finish('error'); });
describe('V4.3.97 şampiyonluk videosu', () => {
  it('V4.3.102: kulüp adı ŞAMPİYON ile aynı boyda, büyük harf, iki videoda aynı efekt', () => {
    for (const g of ['M', 'F'] as const) { const q = CV.CV_CFG[g]; expect(q.h).toBeGreaterThan(0.07); expect(q.h).toBeLessThan(0.1); /* V4.3.235: ad ŞAMPİYON yazısından küçük ve dar */ expect(q.maxW).toBeLessThanOrEqual(0.44); expect(q.cy + (q.h * 0.727) / 2).toBeLessThanOrEqual(1); }
    const c = rd('web-app/src/ui/ChampionVideo.tsx'); expect(c).toContain("toLocaleUpperCase('tr')"); expect(c).toContain('lineHeight: 1,'); expect((c.match(/className="cv-name"/g) || []).length).toBe(1);
  });
  it('V4.3.103: tarayıcının kendi atla/medya düğmesi kapalı (yalnız "Kutlamayı Atla" kalır)', () => {
    const c = rd('web-app/src/ui/ChampionVideo.tsx'); expect(c).toContain('disableRemotePlayback'); expect(c).toContain("pointerEvents: 'none'"); expect(c).toContain("'nexttrack'"); expect(c).toContain('webkit-media-controls'); expect((c.match(/Kutlamayı Atla/g) || []).length).toBe(1);
  });
  it('video dosyaları özgün (içerik/süre/ses değiştirilmedi): bayt bayt aynı', () => {
    expect(existsSync('web-app/public/videos/erkek.mp4') && existsSync('web-app/public/videos/kadin.mp4')).toBe(true);
    expect(sha('web-app/public/videos/erkek.mp4')).toBe('3f996cf59eb636d01552e791d74cc286056ecd600010eab1019459af7d586825' /* kullanıcının gönderdiği özgün erkek.mp4 */);
    expect(sha('web-app/public/videos/kadin.mp4')).toBe('4424a6e52d1d03ee8aa5e9dd67b7927751eda754e875036bf26ec5014ade032f' /* kullanıcının gönderdiği özgün kadin.mp4 */);
  });
  it('cinsiyete göre otomatik seçim; eski kayıtlarda lig kimliğinden; bilinmiyorsa HİÇ video yok (yanlış video asla)', () => {
    expect(CV.genderOf(sv('M'))).toBe('M'); expect(CV.genderOf(sv('F'))).toBe('F'); expect(CV.cvSrc('M')).toContain('erkek.mp4'); expect(CV.cvSrc('F')).toContain('kadin.mp4');
    expect(CV.genderOf({ club: { name: 'x' }, leagueId: 'F-TR-2' } as any)).toBe('F'); expect(CV.genderOf({ club: { name: 'x' }, leagueId: 'M-TR-2' } as any)).toBe('M');
    expect(CV.genderOf({ club: { name: 'x' } } as any)).toBeNull(); let marked = 0; expect(CV.playReal({ club: { name: 'x' } } as any, 'league:1', () => { marked++; })).toBe(false); expect(marked).toBe(0); expect(CV.current()).toBeNull();
  });
  it('gerçek şampiyonluk: bir kez oynar, oynatma anında kaydedilir; yeniden başlatma (kayıtlı) tekrar oynatmaz; bitince onEnd', () => {
    const save: any = sv('F'); let ended = 0; const mark = (fn: (x: any) => void) => fn(save);
    expect(CV.playReal(save, 'league:3', mark, () => ended++)).toBe(true); expect(CV.current()?.gender).toBe('F'); expect(CV.current()?.club).toBe('Yeni FK'); expect(CV.current()?.mode).toBe('real'); expect(save.champVids['league:3']).toBe(1);
    expect(CV.playReal(save, 'league:3', mark)).toBe(false); // zaten oynuyor/oynandı
    CV.finish('skipped'); expect(ended).toBe(1); expect(CV.current()).toBeNull(); expect(CV.playReal(save, 'league:3', mark)).toBe(false); // yeniden açılışta tekrar yok
    expect(CV.playReal(save, 'cup:champions:5', mark)).toBe(true); CV.finish('ended'); expect(save.champVids['cup:champions:5']).toBe(1); // başka şampiyonluk ayrı hak
  });
  it('test modu: kayıt/ödül/hak üretmez; aynı oynatıcı; sınırsız tekrar; kulüp adı gösterilir', () => {
    const save: any = sv('M'); const before = JSON.stringify(save);
    for (let i = 0; i < 3; i++) { expect(CV.play({ gender: i % 2 ? 'M' : 'F', club: 'Yeni FK', mode: 'test' })).toBe(true); expect(CV.current()?.mode).toBe('test'); CV.finish('skipped'); }
    expect(JSON.stringify(save)).toBe(before); expect(save.champVids).toBeUndefined();
  });
  it('kulüp adı: gerçek görüntü dikdörtgenine göre; uzun ad taşmadan küçülür; her ekran oranında yatay ortalı', () => {
    for (const [cw, ch] of [[1280, 720], [2400, 1080], [800, 360], [1024, 1366], [640, 640]]) { const r = videoRect(cw, ch, 1280, 720); expect(r.w / r.h).toBeCloseTo(16 / 9, 3); expect(r.x).toBeGreaterThanOrEqual(0); expect(r.y).toBeGreaterThanOrEqual(0); expect(r.x + r.w).toBeLessThanOrEqual(cw + 1e-6); expect(r.y + r.h).toBeLessThanOrEqual(ch + 1e-6); expect(r.x + r.w / 2).toBeCloseTo(cw / 2, 3); }
    for (const [cw, ch] of [[2576, 1160], [1280, 720], [800, 600], [1024, 1366]]) { for (const g of ['M', 'F'] as const) { const q = CV.CV_CFG[g]; const r = coverRect(cw, ch, 1280, 720, q.cx, q.cy); expect(r.x).toBeLessThanOrEqual(1e-6); expect(r.y).toBeLessThanOrEqual(1e-6); expect(r.x + r.w).toBeGreaterThanOrEqual(cw - 1e-6); expect(r.y + r.h).toBeGreaterThanOrEqual(ch - 1e-6); const ty = r.y + r.h * q.cy, tx = r.x + r.w * q.cx; expect(ty).toBeGreaterThan(0); expect(ty).toBeLessThan(ch); expect(tx).toBeGreaterThan(0); expect(tx).toBeLessThan(cw); } }
    const r = videoRect(1280, 720, 1280, 720); const base = r.h * 0.05; const maxW = r.w * 0.52; expect(fitFont('FK', base, maxW)).toBe(base); const long = 'Anadolu Yıldızları Spor Kulübü Gençlik ve Gelecek Derneği'; const f = fitFont(long, base, maxW); expect(f).toBeLessThan(base); expect(f).toBeGreaterThanOrEqual(8);
  });
  it('oynatıcı: sesli başlatma, "Kutlamayı Atla" + hızlı ileri ikonu, ayrı ses aç/kapa, güvenli alan, kaydırma kilidi, ses geri yükleme', () => {
    const c = rd('web-app/src/ui/ChampionVideo.tsx'); expect(c).toContain('Kutlamayı Atla'); expect(c).toContain('M3 5v14l8.5-7L3 5zm9 0v14l8.5-7L12 5z'); expect(c).toContain('cv-mute'); expect(c).toContain('v.muted = false'); expect(c).not.toMatch(/<video[^>]*\smuted[\s>=]/); expect(c).toContain('max(8px, env(safe-area-inset-${side}'); expect(c).toContain("b.style.overflow = 'hidden'"); expect(c).toContain('holdSfx(true)'); expect(c).toContain('holdSfx(false)'); expect(c).toContain("objectFit: 'fill'"); expect(c).not.toContain('cv-tap'); expect(c).toContain('onPlaying'); expect(c).toContain('poster='); expect(c).toContain("o.lock('landscape')");
    expect(c).toContain('cfg.at + CV.NAME_DELAY'); expect(c).toContain('@keyframes cvNameIn'); expect(c).toContain('@keyframes cvNameShine'); expect(c).toContain('linear-gradient(100deg'); expect(CV.NAME_DELAY).toBeGreaterThan(0.3);
    expect(c.indexOf('cv-mute')).toBeLessThan(c.indexOf('cv-skip')); // ses düğmesi atla düğmesinin soluna
  });
  it('tetikleyiciler: lig (sezon sonu) + kupa/turnuva; oynarken eski kutlama beklemeye alınır; test ekranı kayıt yazmaz', () => {
    const m = rd('web-app/src/screens/match.tsx'); expect(m).toContain("CV.playReal(s, cvKey"); expect(m).toContain('!cvPending && !cvBusy && <SeasonCelebration'); const a = rd('web-app/src/App.tsx'); expect(rd('web-app/src/ui/Presenter.tsx')).toContain('CV.playReal(sv, `cup:${a.id}`'); expect(a).toContain('<ChampionVideoHost />');
    const t = rd('web-app/src/screens/champTest.tsx'); expect(t).toContain("mode: 'test'"); expect(t).not.toMatch(/mutate|mut\(/); expect(t).toContain('Erkek Şampiyonluk Testi'); expect(t).toContain('Kadın Şampiyonluk Testi'); expect(t).toContain("/api/roles/champ-test");
  });
  it('yönetim testi: yalnız yetkili (sunucu denetler); CHAMP_TEST=off ile kapanır', async () => {
    const roles: any = { roleOf: async (u: number) => (u === 1 ? 'founder' : u === 2 ? 'admin' : u === 3 ? 'mod' : u === 4 ? 'support' : null) }; const app = express(); const auth: any = (q: any, _r: any, n: any) => { q.user = { id: Number(q.headers['x-u']) }; n(); }; const api = express.Router(); registerRoles(api as any, roles, auth, auth); app.use('/api', api);
    const srv = http.createServer(app); await new Promise<void>((r) => srv.listen(0, r)); const port = (srv.address() as any).port; const get = (u: number) => new Promise<{ s: number; b: any }>((res) => { http.get({ port, path: '/api/roles/champ-test', headers: { 'x-u': String(u) } }, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res({ s: r.statusCode || 0, b: JSON.parse(d || '{}') })); }); });
    try { expect((await get(1)).s).toBe(200); expect((await get(2)).s).toBe(200); expect((await get(3)).s).toBe(403); expect((await get(4)).s).toBe(403); expect((await get(99)).s).toBe(403); process.env.CHAMP_TEST = 'off'; expect((await get(1)).s).toBe(403); } finally { delete process.env.CHAMP_TEST; srv.close(); }
  });
});
