// KART GELİŞTİRME EKRANI: hedef kart + malzeme kartları (1–10) → XP → seçilen özellik grubu.
import { useEffect, useMemo, useState } from 'react';
import { Select } from '../ui/Select';
import { GROUP_TR, groupsFor, groupValue, maxAffordable, planUpgrade, xpOfGen, upgOf, capacity, MATERIAL_BLOCK_TR, type UpgGroup, type Player } from '@fi/shared';
import { useStore } from '../game/store';
import type { Save } from '../game/state';
import { UPG, blockReason, listedIds, runUpgrade, syncUpgCfg } from '../game/upgrade';
import { Modal, PlayerCard, money } from '../ui/common';
import { askConfirm } from '../ui/confirmBox';

type Res = { ok: boolean; err?: string; gold?: number; before?: number; after?: number; ovrBefore?: number; ovrAfter?: number; used?: number; group?: UpgGroup };
const ERR: Record<string, string> = { disabled: 'Kart geliştirme şu an kapalı.', no_gold: 'Yeterli Altın yok.', no_xp: 'Yeterli geliştirme puanı yok.', capacity: 'Bu özellik için sınıra ulaşıldı.', card_blocked: 'Seçilen kartlardan biri artık kullanılamaz.', too_many_cards: 'Çok fazla kart seçildi.', state_changed: 'Kadro değişti, işlem iptal edildi. Kartların korundu.', limit: 'Geliştirme sınırı aşılır.', bad_cost: 'Maliyet doğrulanamadı.', card_busy: 'Bir kart pazarda veya bekleyen işlemde.', card_used: 'Bu kart zaten kullanılmış.', duplicate_card: 'Aynı kart iki kez seçilemez.' };
export function CardUpgrade({ target, onClose }: { target: Player; onClose: () => void }) {
  const save = useStore((x) => x.save as Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const cfg = UPG.cfg; const p = save.players.find((x) => x.id === target.id) || target; const [sel, setSel] = useState<string[]>([]); const [group, setGroup] = useState<UpgGroup>(groupsFor(p.position)[0]);
  const [pts, setPts] = useState(0); const [busy, setBusy] = useState(false); const [res, setRes] = useState<Res | null>(null); const [listed, setListed] = useState<Set<string>>(new Set());
  const [gen, setGen] = useState('all'); const [pos, setPos] = useState('all');
  useEffect(() => { void syncUpgCfg(); void listedIds().then(setListed); }, []);
  const rows = useMemo(() => save.players.filter((x) => x.id !== p.id).map((x) => ({ x, why: blockReason(save, x, p.id, listed) })).filter(({ x }) => (gen === 'all' || (gen === '40' ? x.ovr < 60 : gen === '60' ? x.ovr >= 60 && x.ovr < 80 : x.ovr >= 80)) && (pos === 'all' || x.position === pos)).sort((a, b) => Number(!!a.why) - Number(!!b.why) || a.x.ovr - b.x.ovr), [save.players, save.lineupIds, save.benchIds, p.id, listed, gen, pos]);
  const mats = sel.map((id) => save.players.find((x) => x.id === id)).filter(Boolean) as Player[]; const mxp = mats.reduce((a, m) => a + xpOfGen(cfg, m.ovr), 0); const u = upgOf(p);
  const best = maxAffordable(p, cfg, group, mxp, save.money); const n = Math.min(pts || best, best); const plan = n > 0 ? planUpgrade(p, cfg, group, n, mxp) : null; const cap = capacity(p, cfg, group);
  useEffect(() => { setPts(0); }, [group, sel.length]);
  const toggle = (id: string, why: string | null) => { if (why) return; setSel((s) => (s.includes(id) ? s.filter((q) => q !== id) : s.length >= cfg.maxCards ? s : [...s, id])); };
  const go = async () => {
    if (!plan || !plan.ok || busy) return; const warn = mats.length ? `${mats.length} kart kalıcı olarak silinecek ve geri alınamaz. ` : '';
    if (!(await askConfirm(`${warn}${p.name}: ${GROUP_TR[group]} ${plan.before} → ${plan.after} (+${n}). Maliyet: ${money(plan.gold)} Altın. Onaylıyor musun?`))) return;
    setBusy(true); const r = await runUpgrade(() => useStore.getState().save as Save, mut, p.id, sel, group, n); setBusy(false);
    if (r.ok) { setRes({ ...r, group }); setSel([]); void listedIds().then(setListed); } else notify(ERR[r.err || ''] || `İşlem yapılamadı (${r.err}). Kartların ve Altının korundu.`);
  };
  if (!cfg.enabled) return <Modal onClose={onClose}><div className="card">{ERR.disabled}</div></Modal>;
  const poss = [...new Set(save.players.map((x) => x.position))];
  return <Modal onClose={onClose}><div className="upg" style={{ maxHeight: '86vh', overflow: 'auto' }}>
    <div className="row2" style={{ gap: 10, alignItems: 'center' }}><PlayerCard p={p} variant="medium" /><div className="sm" style={{ flex: 1 }}><b>{p.name}</b><br />GEN {p.ovr} · {p.position}<br />Birikmiş puan: <b>{u.xp}</b> · Geliştirme: <b>{u.total}/{cfg.totalMax}</b></div></div>
    {res && <div className="card upg-done" style={{ animation: 'upgPop .6s ease' }}><b>Geliştirme tamamlandı!</b><div>{GROUP_TR[res.group!]}: {res.before} → <b className="upg-up">{res.after}</b> (+{(res.after || 0) - (res.before || 0)})</div><div className="sm mut">GEN {res.ovrBefore} → {res.ovrAfter} · {res.used} kart kullanıldı · {money(res.gold || 0)} Altın</div></div>}
    <div className="upg-grp" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0' }}>{groupsFor(p.position).map((g) => <button key={g} className={`btn ${g === group ? '' : 'sec'}`} onClick={() => setGroup(g)}>{GROUP_TR[g]} {groupValue(p.attrs, g)}{(u.pts[g] || 0) ? ` (+${u.pts[g]})` : ''}</button>)}</div>
    <div className="card sm"><div>{GROUP_TR[group]}: <b>{groupValue(p.attrs, group)}</b> → <b className="upg-up">{plan?.ok ? plan.after : groupValue(p.attrs, group)}</b>{plan?.ok && ` (+${n})`}</div>
      <div>Seçilen malzeme: <b>{mats.length}/{cfg.maxCards}</b> · Toplam puan: <b>{mxp}</b> (+{u.xp} birikmiş)</div><div>Geliştirme maliyeti: <b>{plan?.ok ? money(plan.gold) : 0} Altın</b> · Kalan kapasite: <b>{cap}</b></div>
      <div className="row2" style={{ gap: 6, marginTop: 6 }}><button className="btn sec" disabled={n <= 1} onClick={() => setPts(n - 1)}>−</button><b style={{ minWidth: 40, textAlign: 'center' }}>+{n}</b><button className="btn sec" disabled={n >= best} onClick={() => setPts(n + 1)}>+</button>
        <button className="btn" style={{ flex: 1 }} disabled={!plan?.ok || busy} onClick={go}>{busy ? '…' : 'Geliştir'}</button></div>{best === 0 && <small className="mut">{cap === 0 ? 'Bu özellik sınıra ulaştı.' : 'Puan veya Altın yetersiz: daha fazla kart seç.'}</small>}</div>
    <div className="row2" style={{ gap: 6, margin: '8px 0' }}><Select className="inp" value={gen} onChange={(e) => setGen(e.target.value)}><option value="all">Tüm GEN</option><option value="40">GEN &lt;60</option><option value="60">GEN 60–79</option><option value="80">GEN 80+</option></Select>
      <Select className="inp" value={pos} onChange={(e) => setPos(e.target.value)}><option value="all">Tüm mevkiler</option>{poss.map((q) => <option key={q} value={q}>{q}</option>)}</Select></div>
    <div style={{ display: 'grid', gap: 4 }}>{rows.length === 0 && <div className="card sm mut">Malzeme olarak kullanılabilecek kart yok.</div>}{rows.map(({ x, why }) => { const on = sel.includes(x.id); return <button key={x.id} className="card row2 sm" disabled={!!why} onClick={() => toggle(x.id, why)} style={{ minHeight: 44, textAlign: 'left', opacity: why ? 0.5 : 1, outline: on ? '2px solid var(--gold,#e3b341)' : 'none' }}>
      <span style={{ flex: 1 }}>{on ? '✓ ' : ''}<b>{x.name}</b> · {x.position} · GEN {x.ovr}</span><span className="mut">{why ? MATERIAL_BLOCK_TR[why] : `+${xpOfGen(cfg, x.ovr)} puan`}</span></button>; })}</div>
    <small className="mut">Seçilen kartlar kalıcı olarak silinir. Kilitli, ilk 11, yedek, kiralık ve pazardaki kartlar kullanılamaz.</small>
  </div></Modal>;
}
