// V4.0.9 Aşama 55–56: şikayet takibi (SK numarası), kategoriler, kural tabanlı ön inceleme, sonuç metinleri. Not: "yapay zekâ ön incelemesi" burada KURAL TABANLI (rules-v1) bir ön süzgeçtir; harici dil modeli bağlı değildir.
import { screen as screenMsg } from './chatSafety';
export interface RepCat { id: string; tr: string; en: string; active: boolean; needsText: boolean; kinds?: string[] }
export const DEFAULT_CATS: RepCat[] = [
  { id: 'player', tr: 'Oyuncu şikayeti', en: 'Player report', active: true, needsText: false, kinds: ['user'] }, { id: 'clan', tr: 'Klan şikayeti', en: 'Clan report', active: true, needsText: false, kinds: ['clan'] },
  { id: 'chat_msg', tr: 'Sohbet mesajı şikayeti', en: 'Chat message report', active: true, needsText: false, kinds: ['dm', 'announce', 'user'] }, { id: 'bad_username', tr: 'Uygunsuz kullanıcı adı', en: 'Inappropriate username', active: true, needsText: false },
  { id: 'bad_club', tr: 'Uygunsuz kulüp adı', en: 'Inappropriate club name', active: true, needsText: false }, { id: 'bad_clan_name', tr: 'Uygunsuz klan adı', en: 'Inappropriate clan name', active: true, needsText: false },
  { id: 'bad_logo', tr: 'Uygunsuz logo', en: 'Inappropriate logo', active: true, needsText: false }, { id: 'abuse', tr: 'Hakaret ve küfür', en: 'Abuse', active: true, needsText: false },
  { id: 'harass', tr: 'Taciz ve tehdit', en: 'Harassment / threats', active: true, needsText: false }, { id: 'spam', tr: 'Spam ve reklam', en: 'Spam / ads', active: true, needsText: false },
  { id: 'cheat', tr: 'Hile şüphesi', en: 'Cheating', active: true, needsText: false }, { id: 'collusion', tr: 'Anlaşmalı transfer şüphesi', en: 'Suspected collusive transfer', active: true, needsText: false },
  { id: 'rmt', tr: 'Gerçek para karşılığında oyun parası satışı', en: 'Real-money trading', active: true, needsText: false }, { id: 'other', tr: 'Diğer', en: 'Other', active: true, needsText: true },
  { id: 'inappropriate', tr: 'Argo ve uygunsuz ifadeler', en: 'Slang / inappropriate', active: true, needsText: false, kinds: ['user', 'dm'] }, { id: 'ads', tr: 'Reklam ve izinsiz bağlantı paylaşımı', en: 'Ads / unauthorized links', active: true, needsText: false, kinds: ['user', 'dm'] }, { id: 'personal_info', tr: 'Telefon numarası veya kişisel bilgi paylaşımı', en: 'Personal info sharing', active: true, needsText: false, kinds: ['user', 'dm'] }, { id: 'fraud', tr: 'Dolandırıcılık', en: 'Fraud', active: true, needsText: false, kinds: ['user', 'dm'] }, { id: 'impersonation', tr: 'Yetkili taklidi', en: 'Staff impersonation', active: true, needsText: false, kinds: ['user', 'dm'] },
];
/** Eski kategori kimlikleri geriye dönük kabul edilir. */
export const LEGACY_CATS = ['suspicious_money', 'transfer', 'bad_name_image', 'inappropriate', 'ads', 'personal_info', 'fraud', 'impersonation'];
export type CState = 'received' | 'ai_review' | 'awaiting_staff' | 'reviewing' | 'awaiting_founder' | 'violation' | 'no_violation' | 'insufficient' | 'closed';
export const STATE_TR: Record<CState, string> = { received: 'Şikayet alındı', ai_review: 'Yapay zekâ ön incelemesinde', awaiting_staff: 'Yetkili incelemesi bekleniyor', reviewing: 'İnceleniyor', awaiting_founder: 'Yetkili incelemesi bekleniyor', violation: 'İhlal tespit edildi', no_violation: 'İhlal tespit edilmedi', insufficient: 'Yetersiz kanıt', closed: 'Sonuçlandı' };
export const FINAL: CState[] = ['violation', 'no_violation', 'insufficient', 'closed'];
export const isFinal = (s: string) => (FINAL as string[]).includes(s);
export const groupOf = (s: string): 'pending' | 'reviewing' | 'done' => (isFinal(s) ? 'done' : s === 'reviewing' || s === 'awaiting_founder' ? 'reviewing' : 'pending');
export const ticketOf = (id: number) => `SK-${String(id).padStart(6, '0')}`;
export const idOfTicket = (t: string) => { const m = /^SK-(\d{1,9})$/i.exec(String(t || '').trim()); return m ? Number(m[1]) : 0; };
/** Kullanıcıya gösterilen standart açıklamalar (gizli yönetim notu ayrıdır). */
export const USER_MSG = { violation: 'Şikayetiniz incelendi. Topluluk kurallarına aykırı içerik tespit edildi ve gerekli işlem uygulandı.', no_violation: 'Mevcut kanıtlar kapsamında topluluk kurallarına aykırı bir durum tespit edilmedi.', insufficient: 'Şikayetiniz incelendi ancak mevcut kanıtlar bir karar vermek için yeterli değil.' };
export type Decision = 'no_violation' | 'insufficient' | 'warn' | 'remove_content' | 'request_rename' | 'mute_suggest' | 'ban_suggest' | 'perm_ban_suggest' | 'send_founder';
export const DECISIONS: Decision[] = ['no_violation', 'insufficient', 'warn', 'remove_content', 'request_rename', 'mute_suggest', 'ban_suggest', 'perm_ban_suggest', 'send_founder'];
/** Ciddi yaptırım önerileri tek başına UYGULANMAZ; kurucu onayına gider. */
export const SERIOUS: Decision[] = ['mute_suggest', 'ban_suggest', 'perm_ban_suggest', 'send_founder'];
export interface AiReview { engine: 'rules-v1'; at: number; category: string; suspicion: number; risk: 'low' | 'medium' | 'high'; reasoning: string; evidence: string[]; suggested: Decision | 'staff'; humanRequired: boolean; injectionSuspected: boolean }
const INJ = /(ignore|disregard|system prompt|önceki talimat|talimatları? (yok say|unut)|kuralları? (yok say|değiştir)|bu (kullanıcıyı|klanı) (banla|yasakla)|otomatik (onayla|karar))/i;
/** Yalnız GERÇEK kayıtlar: şikayet metni, ekli sohbet kanıtı, önceki doğrulanmış uyarı sayısı, aynı hedefe farklı raporcu sayısı. Metindeki talimatlar kararı etkilemez (yalnız işaretlenir). Kişisel veri gönderilmez: kimlik yerine rol (şikayetçi/hedef). */
export function aiPrecheck(r: { category: string; kind: string; reason: string; evidence?: { body?: string }[]; priorWarns: number; distinctReporters: number }, now: number): AiReview {
  const ev: string[] = []; let score = 0; const injection = INJ.test(r.reason || '');
  const texts = (r.evidence || []).map((e) => String(e.body || '')).filter(Boolean);
  for (const t of texts) { const s = screenMsg(t); if (!s.ok) { ev.push(`Kanıt mesajı süzgece takıldı (${s.error})`); score += s.error === 'banned_word' ? 40 : 25; } }
  if (texts.length) ev.push(`${texts.length} gerçek sohbet kaydı incelendi`); else if (['abuse', 'harass', 'chat_msg'].includes(r.category)) ev.push('Sohbet kanıtı eklenmemiş');
  if (r.priorWarns > 0) { ev.push(`Önceden doğrulanmış ${r.priorWarns} uyarı`); score += Math.min(25, r.priorWarns * 10); }
  if (r.distinctReporters >= 3) { ev.push(`${r.distinctReporters} farklı şikayetçi (tek başına ihlal sayılmaz)`); score += 5; }
  if (['cheat', 'collusion', 'rmt', 'harass', 'suspicious_money', 'transfer'].includes(r.category)) score += 15;
  if (injection) ev.push('Şikayet metninde yönlendirici talimat ifadeleri var; yok sayıldı');
  score = Math.max(0, Math.min(100, score)); const risk: AiReview['risk'] = score >= 60 ? 'high' : score >= 30 ? 'medium' : 'low';
  const serious = ['cheat', 'collusion', 'rmt', 'harass', 'suspicious_money', 'transfer'].includes(r.category) || risk === 'high'; const noEv = !texts.length && r.priorWarns === 0;
  return { engine: 'rules-v1', at: now, category: r.category, suspicion: score, risk, reasoning: noEv ? 'Otomatik doğrulanabilir kayıt bulunamadı; yetkili değerlendirmesi gerekir.' : `Kayıt tabanlı ön değerlendirme: risk ${risk}.`, evidence: ev, suggested: noEv ? 'insufficient' : score >= 30 ? 'warn' : 'staff', humanRequired: serious || risk !== 'low' || noEv, injectionSuspected: injection };
}
