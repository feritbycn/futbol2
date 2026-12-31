// V4.3.259: takım adı başka oyuncuda/oyun takımlarında olduğu için sunucuda kulüp kaydı açılamayan oyuncuya ücretsiz yeni ad seçtirir.
// Kayıt sunucuda yapılır (/api/club: ad atomik ayrılır); ancak onaydan sonra telefondaki ad değişir. Kapatılabilir; sorun sürüyorsa sonraki açılışta yeniden çıkar.
import React, { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import type * as G from '../game/state';
import { useNameFix } from '../game/adminSync';
import { applyLocal, norm, newOpId } from '../game/profileFees';
import { api } from '../game/online';
import { useTurn } from '../game/present';
import { useClubNameCheck, ClubNameStatus } from './ClubNameField';
import { Icon } from './common';

export function ClubNameFix() {
  const L = (a: string, b: string) => (getLang() === 'en' ? b : a); const fix = useNameFix(); const home = useStore((x) => x.screen === 'home'), cur = useStore((x) => (x.save as G.Save | null)?.club?.name || ''), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const [val, setVal] = useState(''), [skip, setSkip] = useState(false), [busy, setBusy] = useState(false), [msg, setMsg] = useState(''); const lock = useRef(false);
  const need = !!fix.err && !!fix.body && fix.name === cur.slice(0, 28); const turn = useTurn('clubName', need && home && !skip); useEffect(() => { if (need) setVal(cur); }, [need, cur]);
  const v = norm(val); const cn = useClubNameCheck(turn ? val : ''); if (!turn) return null; const ok = !cn.checking && cn.res.state === 'ok' && v.length >= 3;
  const save = async () => {
    if (lock.current || !ok) return; lock.current = true; setBusy(true); setMsg('');
    try { const r = await api<any>('POST', '/api/club', { ...fix.body, name: v }); if (!r.ok) { setMsg(r.data?.error === 'club_name_taken' ? L('Bu adı az önce başka biri aldı. Başka bir ad dene.', 'Someone just took this name. Try another.') : r.data?.error === 'club_name_invalid' ? L('Takım adı geçersiz.', 'Invalid team name.') : L('Bağlantı hatası, tekrar dene.', 'Connection error, try again.')); return; }
      const nm = String(r.data?.name || v); mut((x: G.Save) => applyLocal(x, 'clubName', nm, 0, `cnfix:${newOpId()}`)); useNameFix.setState({ name: '', err: '', body: null }); notify(L(`Takımının adı artık ${nm}.`, `Your team is now ${nm}.`));
    } finally { lock.current = false; setBusy(false); }
  };
  return <div className="so-ov" role="presentation"><div className="so-box nask" role="dialog" aria-modal="true" aria-labelledby="cnf-t">
    <div className="so-hd"><span className="so-ic"><Icon name="shield" size={30} /></span><h3 id="cnf-t">{L('Takımına yeni bir ad seç', 'Choose a new team name')}</h3></div>
    <p className="so-p">{fix.err === 'club_name_taken' ? L(`“${cur}” adı zaten kullanılıyor. Çevrimiçi kaydının tamamlanması için boş bir ad seç; ücretsizdir.`, `“${cur}” is already in use. Pick a free name to complete your online registration; no charge.`) : L(`“${cur}” adı uygun değil. Çevrimiçi kaydının tamamlanması için başka bir ad seç; ücretsizdir.`, `“${cur}” is not allowed. Pick another name to complete your online registration; no charge.`)}</p>
    <input className="cnf-in" value={val} maxLength={20} disabled={busy} onChange={(e) => { setVal(e.target.value); setMsg(''); }} aria-label={L('Takım adı', 'Team name')} /><ClubNameStatus res={cn.res} checking={cn.checking} onPick={setVal} />
    {msg && <div className="sm" role="alert" style={{ color: '#ff8b84', marginTop: 4 }}>{msg}</div>}
    <div className="so-bt" style={{ marginTop: 10 }}><button type="button" className="so-no" disabled={busy} onClick={() => setSkip(true)}>{L('Sonra', 'Later')}</button><button type="button" className="so-go" disabled={busy || !ok} onClick={() => void save()}>{busy ? L('Kaydediliyor…', 'Saving…') : L('Kaydet', 'Save')}</button></div>
  </div></div>;
}
