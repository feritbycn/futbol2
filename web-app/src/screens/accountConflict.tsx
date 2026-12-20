// V4.3.147: Google hesabında başka bir kulüp kayıtlıysa açılan karşılaştırma penceresi (Ayarlar paneli ve Hesabım ortak kullanır).
// Mevcut hesapla devam: HİÇBİR sunucu değişikliği yapılmaz (Google bağlantısı ve bulut kaydı olduğu gibi kalır).
// Bulut hesabıyla devam: mevcut ilerleme yedeklenip doğrulanır, sonra seçilen bulut kaydı doğrulanarak yüklenir. Vazgeç: değişiklik yok.
import React, { useMemo, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as O from '../game/oauthClient';
import { AccountCompare } from '../ui/AccountCompare';
import { localData, cloudData, cmpErr } from '../game/accountCompareData';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export type LoginCmp = { provider: O.Provider; poll: string; other: O.Summary; mine: O.Summary };

export function LoginConflict({ cmp, onClose }: { cmp: LoginCmp; onClose: () => void }) {
  const s = useStore((x) => x.save as G.Save), setSave = useStore((x) => x.setSave), notify = useStore((x) => x.notify);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const mine = useMemo(() => { const d = localData(s); return { ...d, clan: d.clan || cmp.mine.clan }; }, [s, cmp]);
  const keepDevice = () => { notify(L('Bu cihazdaki ilerleme korundu. Google hesabındaki kayıt ve bağlantı değiştirilmedi.', 'Kept this device’s progress. The Google account was not changed.')); onClose(); };
  const keepCloud = async () => {
    if (busy) return; setBusy(true); setErr('');
    try {
      const o = await O.resolve(cmp.poll, 'keep_server');
      if (o.kind !== 'login') return setErr(cmpErr((o as any).error, O.ERR_TR) + ((o as any).error === 'expired' ? ' ' + L('Google ile yeniden giriş yapman gerekiyor.', 'Please sign in with Google again.') : ''));
      const r = await O.switchAccount(o);
      if (!r.ok) return setErr(L('Hesap geçişi tamamlanmadı. ', 'Account switch failed. ') + cmpErr(r.err, { ...O.ERR_TR, backup_unverified: 'Mevcut ilerleme yedeklenemediği için geçiş yapılmadı.', local_invalid: 'Bu cihazdaki kayıt doğrulanamadı.', banned: 'Bu hesabın çevrimiçi erişimi kısıtlanmış.', remote_missing: 'Bulut kaydı indirilemedi ya da doğrulanamadı.' }));
      if (r.json) setSave(JSON.parse(r.json));
      notify(L(`${o.user.username} hesabına geçildi. Önceki ilerleme yedeklendi.`, 'Switched account. Previous progress was backed up.')); onClose();
    } catch { setErr(cmpErr('offline', {})); } finally { setBusy(false); }
  };
  const pn = cmp.provider === 'google' ? 'Google' : 'Facebook';
  return <AccountCompare icon="cloud" title={L('Hangi hesapla devam etmek istiyorsun?', 'Which account do you want to continue with?')}
    sub={L(`Bu ${pn} hesabında kayıtlı başka bir kulüp var.`, `This ${pn} account already has another club.`)}
    left={{ head: L('Bu cihazdaki hesap', 'This device'), atLabel: L('Son kayıt', 'Last save'), data: mine, cta: L('Mevcut hesapla devam et', 'Continue with this device'), onPick: keepDevice }}
    right={{ head: L(`${pn} bulut hesabı`, `${pn} cloud account`), atLabel: L('Son yedek', 'Last backup'), data: cloudData(cmp.other), cta: L('Bulut hesabıyla devam et', 'Continue with cloud account'), onPick: () => void keepCloud() }}
    footer={L('Seçim yapmadan kayıtlar değiştirilmez.', 'No record changes unless you choose.')} busy={busy} error={err} onCancel={onClose} />;
}
