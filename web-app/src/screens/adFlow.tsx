import * as IRT from '../game/injuryRt';
import React, { useEffect, useSyncExternalStore } from 'react';
import { toastPush } from '../game/toastMgr';
import { adIncompleteSpec, type TSpec } from '../game/toastSpecs';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as D from '../game/discipline';
import * as A from '../game/ads';
import { Modal } from '../ui/common';
import { errTxt } from './discipline';
import { showResult, type RSpec } from '../game/resultMgr';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** Reklam durumu penceresi: TEST (yalnız geliştirme/test derlemesi, açıkça işaretli) veya "doğrulama bekleniyor". Üretimde sayaç YOKTUR. */
export function AdOverlay() {
  const st = useSyncExternalStore(A.adUiStore.sub, A.adUiStore.get);
  if (!st) return null;
  return <Modal onClose={() => undefined}>{st.kind === 'test'
    ? <><h3 style={{ marginTop: 0 }}>{L('TEST reklamı — üretimden ayrı', 'TEST ad — not production')}</h3><p className="sm mut">{L('Bu yalnızca test derlemesinde görünür; gerçek reklam ve doğrulanmış ödül değildir.', 'Test build only; not a real ad or verified reward.')}</p><div className="big center">{st.left}</div></>
    : <><h3 style={{ marginTop: 0 }}>{L('Doğrulama bekleniyor', 'Waiting for verification')}</h3><p className="sm mut">{L('Reklam tamamlandı; ödül sunucu doğrulamasıyla verilir. Kapatma.', 'Ad finished; the reward is granted after server verification. Please wait.')}</p></>}</Modal>;
}
/** Tüm ekranların ortak reklam akışı: hak kontrolü → reklam → (SSV) doğrulama → ödülün uygulanması. İptal/no-fill/zaman aşımı hak tüketmez. */
export function useAdWatch() {
  const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  useEffect(() => { void A.resumePending((o) => { const r = mut((x: G.Save) => A.applyReward(x, o)) as D.R; notify(r.ok ? 'OK' : errTxt(r.err)); }); }, []);
  return async (req: A.AdReq, ok?: (r: D.R) => string | TSpec | RSpec): Promise<boolean> => {
    if (req.cat === 'health') { const q = useStore.getState().save?.players.find((p) => p.id === req.pid); if (q?.injury && !IRT.canTreat(q)) { notify(IRT.noTreatMsg(getLang() === 'tr')); return false; } } // işe yaramayacak reklam hiç açılmaz
    const r = await A.playAd(req);
    if (!r.ok) { if (r.err === 'verification_pending') toastPush({ cat: 'warning', title: L('DOĞRULAMA BEKLENİYOR', 'VERIFYING'), msg: L('Onaylanınca ödül otomatik uygulanır.', 'The reward applies automatically once confirmed.'), key: `adv:${req.cat}` }); else if (r.err === 'no_fill') toastPush(adIncompleteSpec(req.cat, r.err, getLang() === 'tr')); else notify(errTxt(r.err)); return false; }
    D.setVerified(r.verified); const x = mut((s: G.Save) => A.applyReward(s, req)) as D.R; if (x.ok) { const o = ok ? ok(x) : 'OK'; if (typeof o === 'string') notify(o); else if ('tone' in o) showResult(o); else toastPush(o); } else notify(errTxt(x.err)); return x.ok;
  };
}
