import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import { AUTO_RULE_KEYS, DEFAULT_AUTO_RULES, RULE_TEXT, type AutoRuleKey } from '../game/assistant';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** Otomatik teknik direktör: kurallar ayrı aç/kapa; kayıt yerel maçlara ve (çevrimiçiyse) sunucuya uygulanır. */
export function AssistantRules() {
  const s = useStore((x) => x.save)!, mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const cur = { ...DEFAULT_AUTO_RULES, ...(s.autoRules || {}) } as Record<AutoRuleKey, boolean>; const [draft, setDraft] = useState(cur); const [busy, setBusy] = useState(false); const lang = getLang() === 'tr' ? 'tr' : 'en';
  useEffect(() => { setDraft({ ...DEFAULT_AUTO_RULES, ...(s.autoRules || {}) } as any); }, []);
  const dirty = AUTO_RULE_KEYS.some((k) => draft[k] !== cur[k]);
  const save = async () => { setBusy(true); mut((x: any) => { x.autoRules = { ...draft }; }); let msg = L('Kurallar kaydedildi', 'Rules saved'); try { const { api, getSess } = await import('../game/online'); if (getSess()) { const r = await api('PUT', '/api/assistant/rules', draft); if (!r.ok) msg = L('Yerel kayıt tamam; sunucuya yazılamadı', 'Saved locally; server update failed'); } } catch { /* çevrimdışı */ } setBusy(false); notify(msg); };
  return <Page title={L('Otomatik Teknik Direktör', 'Auto Assistant Manager')} back>
    <div className="card sm mut">{L('Maç sırasında bağlantın koparsa veya müdahale etmezsen asistan geçerli değişiklikleri yapar; her müdahale maç olay günlüğüne yazılır. Çevrimdışı olman seni otomatik yenik saymaz.', 'If you disconnect or do not intervene, the assistant makes valid changes; every action is written to the match event log. Being offline never counts as an automatic loss.')}</div>
    {AUTO_RULE_KEYS.map((k) => <div className="card row" key={k} style={{ gap: 10, alignItems: 'center' }}><div className="sp"><b>{RULE_TEXT[k][lang][0]}</b><div className="sm mut">{RULE_TEXT[k][lang][1]}</div></div><button className={`btn sm ${draft[k] ? '' : 'sec'}`} style={{ minHeight: 44, minWidth: 72 }} aria-pressed={draft[k]} onClick={() => setDraft({ ...draft, [k]: !draft[k] })}>{draft[k] ? L('Açık', 'On') : L('Kapalı', 'Off')}</button></div>)}
    <button className="btn full" style={{ minHeight: 48 }} disabled={!dirty || busy} onClick={save}>{L('Kuralları kaydet', 'Save rules')}</button>
  </Page>;
}
