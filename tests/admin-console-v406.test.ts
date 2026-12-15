import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const con = readFileSync(join(__dirname, '../admin-panel/console.html'), 'utf8'), cls = readFileSync(join(__dirname, '../admin-panel/index.html'), 'utf8');
describe('V4.0.6 Aşama 6 — tek menülü yönetim konsolu (envanter + gerileme)', () => {
  it('klasik sayfadaki her görünüm konsolda erişilebilir (hiçbir özellik silinmedi) ve kategorilere atanmış', () => {
    const views = [...(cls.match(/const VIEWS=\[(.*?)\];/s)![1].matchAll(/\['(\w+)','[\w.]+'\]/g))].map((m) => m[1]); expect(views.length).toBeGreaterThanOrEqual(26);
    const groups = con.match(/const GROUPS=\[(.*?)\];\nconst NAT/s)![1]; const cl = con.match(/const CL=\{(.*?)\};\nconst GROUPS/s)![1];
    for (const v of views) { expect(groups, 'grup: ' + v).toContain(`'c:${v}'`); expect(cl, 'CL: ' + v).toContain(`${v}:[`); expect(cls, 'R.' + v).toMatch(new RegExp(`(async\\s+)?${v}\\s*\\(el`)); }
  });
  it('konsol yerel sekmeleri korunur; 7 kategori; ayar merkezi araması; çift menü yok (klasik yalnız ?v= ile, iç menü gizli)', () => {
    for (const k of ['overview', 'players', 'suspects', 'logs', 'banned', 'support', 'purchases', 'clans', 'chat', 'security', 'transfers']) { expect(con).toContain(`'${k}'`); expect(con).toMatch(new RegExp(`V\\.${k}=`)); }
    for (const g of ['Genel Durum', 'Oyuncular ve Topluluk', 'Yönetim ve Moderasyon', 'Ekonomi ve Kampanyalar', 'Destek', 'Loglar ve Denetim', 'Ayarlar']) expect(con).toContain(`['${g}'`);
    expect(con).toContain('V.settings='); expect(con).toContain('placeholder="Ayar ara'); expect(con).not.toContain('src="/yonetim/klasik"'); expect(con).toContain('/yonetim/klasik?v='); expect(cls).toContain('body.single nav{display:none}');
    const nat = ['overview', 'players', 'suspects', 'logs', 'banned', 'support', 'purchases', 'clans', 'chat', 'security', 'transfers', 'settings']; const gs = con.match(/const GROUPS=\[(.*?)\];\nconst NAT/s)![1]; for (const k of nat) expect(gs).toContain(`'${k}'`);
  });
  it('kaldırılan eski ayrı denetim sekmesi yerine gelişmiş denetim (filtre/dışa aktarım) kullanılır; hediye kodu ve ceza sayfaları menüde', () => {
    expect(con).not.toMatch(/V\.audit=/); expect(con).toContain("'c:audit'"); expect(con).toContain("'c:promo'"); expect(con).toContain("'c:cases'"); expect(cls).toContain('audit-search'); expect(cls).toContain('audit-export');
  });
});
