import React, { useEffect, useSyncExternalStore } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as D from '../game/discipline';
import * as A from '../game/ads';
import { Modal } from '../ui/common';
import { errTxt } from './discipline';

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
  return async (req: A.AdReq, ok?: (r: D.R) => string): Promise<boolean> => {
    const r = await A.playAd(req);
    if (!r.ok) { notify(r.err === 'verification_pending' ? L('Doğrulama bekleniyor; onaylanınca ödül otomatik uygulanır.', 'Verification pending; the reward applies automatically once confirmed.') : r.err === 'no_fill' ? L('Şu an gösterilecek reklam yok. Hakkın harcanmadı.', 'No ad available. Your quota was not used.') : errTxt(r.err)); return false; }
    D.setVerified(r.verified); const x = mut((s: G.Save) => A.applyReward(s, req)) as D.R; notify(x.ok ? (ok ? ok(x) : 'OK') : errTxt(x.err)); return x.ok;
  };
}
