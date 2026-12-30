import { AUTO_RULE_KEYS, DEFAULT_AUTO_RULES, type AutoRuleKey, type AutoRules } from '@fi/match-engine';
export { AUTO_RULE_KEYS, DEFAULT_AUTO_RULES };
export type { AutoRuleKey, AutoRules };
/** 11/64: otomatik TD kural metinleri (ayar ekranı + maç olay günlüğü). */
export const RULE_TEXT: Record<AutoRuleKey, { tr: [string, string]; en: [string, string] }> = {
  unavailableStarter: { tr: ['Sakat/cezalı ilk 11 kontrolü', 'Sakat veya cezalı oyuncu ilk 11’den çıkarılır, uygun yedek girer'], en: ['Injured/suspended starter check', 'Unavailable starters are replaced by a fit substitute'] },
  injurySub: { tr: ['Sakatlıkta değişiklik', 'Sakatlanan oyuncunun yerine uygun yedek girer'], en: ['Injury substitution', 'A fit substitute replaces an injured player'] },
  lowFitnessSub: { tr: ['Kondisyon düşük', 'Yorgun oyuncu uygun yedekle değiştirilir'], en: ['Low fitness', 'A tired player is swapped for a suitable substitute'] },
  redCardReshape: { tr: ['Kırmızı kart', 'Dizilişi yeniden düzenle'], en: ['Red card', 'Reshape the formation'] },
  trailingAttack: { tr: ['Gerideyken', 'Hücuma geç'], en: ['When trailing', 'Switch to attack'] },
  leadingDefend: { tr: ['Öndeyken', 'Savunmayı güçlendir'], en: ['When leading', 'Strengthen the defence'] },
  takerFix: { tr: ['Kaptan / penaltıcı / duran top', 'Atan oyuncu oyundan çıkarsa en uygun oyuncu atılır'], en: ['Captain / penalty / set pieces', 'If a taker leaves the pitch the best available takes over'] },
};
export const isAuto = (ev: any): boolean => !!ev?.data && (ev.data.rule || ev.data.kind === 'auto');
/** Olay günlüğü satırı: asistan müdahalesi → insan okunur metin; asistan olayı değilse null. */
export function autoLine(ev: any, lang: string, team: string): string | null {
  const r = ev?.data?.rule as AutoRuleKey | 'keeperSub' | 'emergencyKeeper' | 'shapeAfterLoss' | undefined; if (!r) return null; const tr = lang === 'tr'; const who = ev.playerName || '', out = ev.otherName || '';
  const head = tr ? `Asistan (${team}): ` : `Assistant (${team}): `;
  switch (r) {
    case 'unavailableStarter': return head + (tr ? `${out} yerine ${who} ilk 11'de` : `${who} starts in place of ${out}`);
    case 'injurySub': return head + (tr ? `sakatlık: ${out} → ${who}` : `injury: ${out} → ${who}`);
    case 'keeperSub': return head + (tr ? `kaleci eksik: ${out} çıktı, yedek kaleci ${who} kaleye geçti` : `keeper missing: ${out} off, substitute keeper ${who} on`);
    case 'lowFitnessSub': return head + (tr ? `kondisyon: ${out} → ${who}` : `fitness: ${out} → ${who}`);
    case 'redCardReshape': return head + (tr ? 'kırmızı kart sonrası diziliş yeniden düzenlendi' : 'formation reshaped after the red card');
    case 'trailingAttack': return head + (tr ? 'geride: hücuma geçildi' : 'trailing: switched to attack');
    case 'leadingDefend': return head + (tr ? 'önde: savunma güçlendirildi' : 'leading: defence strengthened');
    case 'emergencyKeeper': return head + (tr ? `kaleci yok, yedek/hak yok: ${who} kaleye geçti` : `no keeper/sub left: ${who} goes in goal`);
    case 'shapeAfterLoss': return head + (tr ? `${ev.data.men} kişiyle diziliş uyarlandı` : `shape adapted to ${ev.data.men} men`);
    case 'takerFix': return head + (tr ? 'duran top atıcısı güncellendi' : 'set-piece taker updated');
  }
}
