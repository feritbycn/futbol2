package com.futbolimparatorlugu.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;
import java.io.File;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** V4.0.2: üç boyutlu (2x2 / 4x2 / 4x3) "maç" widget'ının TEK çizici. Widget yalnız OKUR: oyunun yazdığı snapshot'ı gösterir; maç başlatmaz, takvimi ilerletmez, ödül vermez.
 *  Kalan süre: snapshot anındaki kalan ms − (elapsedRealtime farkı). Telefon saati değişse de etkilenmez; yeniden başlatma sonrası duvar saati farkına düşer ve eski veri sayılır. */
public final class WidgetRenderer {
    static final String PREFS = "fi_widget", ACTION_TICK = "com.futbolimparatorlugu.app.WIDGET_TICK", ACTION_REFRESH = "com.futbolimparatorlugu.app.WIDGET_REFRESH";
    static final int K2 = 2, K4 = 4, K43 = 43;
    private static final int GOLD = 0xFFE4B950, GREEN = 0xFF65DDA1, WARN = 0xFFFF8585, TXT = 0xFFEAF1FC, SEC = 0xFF9EB3D0;
    private WidgetRenderer() { }

    static JSONObject load(Context c) { try { String j = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("data", null); return j == null ? null : new JSONObject(j); } catch (Exception e) { return null; } }
    static Bitmap bmp(Context c, String name) { try { File f = new File(c.getFilesDir(), "wg_" + name + ".png"); if (!f.exists()) return null; return BitmapFactory.decodeFile(f.getAbsolutePath()); } catch (Throwable t) { return null; } }

    static PendingIntent open(Context c, int req, String to, String fixture) {
        Uri.Builder b = new Uri.Builder().scheme("futbolimp").authority("match").appendQueryParameter("to", to);
        if (fixture != null && !fixture.isEmpty()) b.appendQueryParameter("fixture", fixture);
        Intent i = new Intent(Intent.ACTION_VIEW, b.build()).setPackage(c.getPackageName()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static PendingIntent bcast(Context c, int req, String action) {
        Intent i = new Intent(c, WidgetTickReceiver.class).setAction(action);
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static String hm(long ms) { return new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(ms)); }

    static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        refresh(c, m, Widget2x2Provider.class, K2, R.layout.widget_2x2); refresh(c, m, Widget4x2Provider.class, K4, R.layout.widget_4x2); refresh(c, m, Widget4x3Provider.class, K43, R.layout.widget_4x3);
    }
    private static void refresh(Context c, AppWidgetManager m, Class<?> cls, int kind, int layout) { for (int id : m.getAppWidgetIds(new ComponentName(c, cls))) render(c, m, id, kind, layout); }
    static int count(Context c) { AppWidgetManager m = AppWidgetManager.getInstance(c); int n = 0; for (Class<?> k : new Class<?>[]{Widget2x2Provider.class, Widget4x2Provider.class, Widget4x3Provider.class}) n += m.getAppWidgetIds(new ComponentName(c, k)).length; return n; }

    static void render(Context c, AppWidgetManager mgr, int id, int kind, int layout) {
        RemoteViews v = new RemoteViews(c.getPackageName(), layout);
        JSONObject d = load(c); SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        boolean en = d != null && "en".equals(d.optString("lang"));
        long nowE = SystemClock.elapsedRealtime(), nowW = System.currentTimeMillis(), snapE = sp.getLong("snapElapsed", 0), snapW = sp.getLong("snapWall", 0);
        boolean reboot = nowE < snapE; long age = reboot ? Math.max(0, nowW - snapW) : nowE - snapE; boolean stale = d == null || age > 12L * 3600_000L;
        String st = d == null ? "nodata" : d.optString("state", "none"); String fx = d == null ? "" : d.optString("fixtureId");
        long left = d == null ? 0 : d.optLong("leftMs") - age;
        String label = en ? "NEXT MATCH" : "SONRAKİ MAÇ"; int labelColor = GOLD, sub = 0; String subTxt = en ? "Time to kick-off" : "Maça kalan süre"; String cta = en ? "Get ready ›" : "Maça hazırlan ›"; String to = "prep";
        String count = ""; boolean useChrono = false;
        switch (st) {
            case "nodata": label = en ? "NEXT MATCH" : "SONRAKİ MAÇ"; count = "—"; subTxt = en ? "Match info unavailable" : "Maç bilgisi alınamadı"; cta = en ? "Open game ›" : "Oyunu aç ›"; to = "matches"; break;
            case "login": label = en ? "FOOTBALL EMPIRE" : "FUTBOL İMPARATORLUĞU"; count = "—"; subTxt = en ? "Open the game to link your account" : "Hesabını bağlamak için oyunu aç"; cta = en ? "Open game ›" : "Oyunu aç ›"; to = "matches"; break;
            case "none": label = en ? "NEXT MATCH" : "SONRAKİ MAÇ"; count = "—"; subTxt = en ? "No upcoming match / waiting for new season" : "Yaklaşan maç yok · yeni sezon bekleniyor"; cta = en ? "Open game ›" : "Oyunu aç ›"; to = "matches"; break;
            case "finished": label = en ? "MATCH FINISHED" : "MAÇ BİTTİ"; count = d.optInt("hScore") + " - " + d.optInt("aScore"); subTxt = en ? "Last verified score" : "Son doğrulanmış skor"; cta = en ? "Match summary ›" : "Maç özeti ›"; to = "matches"; break;
            case "live": {
                boolean fresh = age < 120_000L && !reboot;
                if (fresh) { label = d.optBoolean("ht") ? (en ? "● LIVE · HALF-TIME" : "● CANLI · DEVRE ARASI") : (en ? "● LIVE " : "● CANLI ") + d.optInt("minute") + "'"; labelColor = GREEN; count = d.optInt("hScore") + " - " + d.optInt("aScore"); subTxt = en ? "Match in progress" : "Maç sürüyor"; cta = en ? "Continue match ›" : "Maça devam et ›"; to = "live"; }
                else { label = en ? "MATCH" : "MAÇ"; count = d.optInt("hScore") + " - " + d.optInt("aScore"); subTxt = (en ? "Last update " : "Son güncelleme ") + hm(snapW); cta = en ? "Open match ›" : "Maçı aç ›"; to = "matches"; }
                break; }
            case "ready": label = en ? "MATCH READY" : "MAÇ HAZIR"; labelColor = GREEN; count = en ? "READY" : "HAZIR"; subTxt = en ? "Waiting for you to start" : "Başlatmanı bekliyor"; cta = en ? "Open start screen ›" : "Maçı başlat ekranını aç ›"; to = "start"; break;
            case "upcoming": case "lineups": default:
                if (st.equals("lineups")) { label = (en ? "🔒 LINEUPS ANNOUNCED" : "🔒 KADROLAR AÇIKLANDI"); cta = en ? "View lineups ›" : "Kadroları gör ›"; to = "lineups"; }
                if (stale && st.length() > 0) { subTxt = (en ? "Last update " : "Son güncelleme ") + hm(snapW); }
                if (left <= 0) { count = en ? "Verify" : "Doğrula"; subTxt = en ? "Verify status in the game" : "Durumu doğrula"; cta = en ? "Open game ›" : "Oyunu aç ›"; to = "matches"; }
                else if (kind == K2 && left >= 3600_000L) { long m = left / 60_000; count = (m / 60) + (en ? "h " : " sa ") + (m % 60) + (en ? "m" : " dk"); }
                else if (left >= 86_400_000L || Build.VERSION.SDK_INT < 24) { long m = left / 60_000, dd = m / 1440, hh = (m % 1440) / 60, mm = m % 60; count = dd > 0 ? (en ? dd + "d " + hh + "h" : dd + " gün " + hh + " sa") : (hh + ":" + (mm < 10 ? "0" : "") + mm); }
                else useChrono = true;
        }
        v.setTextViewText(R.id.w_label, label); v.setTextColor(R.id.w_label, labelColor); v.setTextViewText(R.id.w_cta, cta);
        v.setViewVisibility(R.id.w_chrono, useChrono ? View.VISIBLE : View.GONE); v.setViewVisibility(R.id.w_count, useChrono ? View.GONE : View.VISIBLE);
        if (useChrono && Build.VERSION.SDK_INT >= 24) { v.setChronometerCountDown(R.id.w_chrono, true); v.setChronometer(R.id.w_chrono, nowE + Math.max(0, left), null, true); } else { v.setTextViewText(R.id.w_count, count); v.setViewVisibility(R.id.w_chrono, View.GONE); v.setViewVisibility(R.id.w_count, View.VISIBLE); }
        v.setTextViewText(R.id.w_sub, subTxt);
        boolean has = d != null && d.optString("home").length() > 0 && !st.equals("login") && !st.equals("none");
        // takımlar (yalnız 'has' ise)
        String hs = has ? d.optString("hs") : "", as = has ? d.optString("as") : ""; boolean mineHome = d != null && "home".equals(d.optString("mine"));
        Bitmap bh = has ? bmp(c, "h") : null, ba = has ? bmp(c, "a") : null;
        if (bh != null) v.setImageViewBitmap(R.id.w_eh, bh); else v.setImageViewResource(R.id.w_eh, R.drawable.widget_emblem_ph);
        if (ba != null) v.setImageViewBitmap(R.id.w_ea, ba); else v.setImageViewResource(R.id.w_ea, R.drawable.widget_emblem_ph);
        v.setViewVisibility(R.id.w_vs, has ? View.VISIBLE : View.INVISIBLE);
        if (kind == K2) { v.setTextViewText(R.id.w_sh, hs); v.setTextViewText(R.id.w_sa, as); v.setTextColor(R.id.w_sh, mineHome ? GOLD : TXT); v.setTextColor(R.id.w_sa, mineHome ? TXT : GOLD); }
        else {
            v.setTextViewText(R.id.w_home, has ? d.optString("home") : ""); v.setTextViewText(R.id.w_away, has ? d.optString("away") : ""); v.setTextColor(R.id.w_home, mineHome ? GOLD : TXT); v.setTextColor(R.id.w_away, mineHome ? TXT : GOLD);
            double hg = has ? d.optDouble("hGen", 0) : 0, ag = has ? d.optDouble("aGen", 0) : 0;
            v.setTextViewText(R.id.w_hg, hg > 0 ? String.format(Locale.getDefault(), "%.1f GEN", hg) : ""); v.setTextViewText(R.id.w_ag, ag > 0 ? String.format(Locale.getDefault(), "%.1f GEN", ag) : "");
            if (kind == K4) v.setTextViewText(R.id.w_comp, has ? d.optString("comp") + (d.optInt("round") > 0 ? " · " + (en ? "Wk " : "") + d.optInt("round") + (en ? "" : ". Hafta") : "") : "");
            else {
                v.setTextViewText(R.id.w_title, (en ? "FOOTBALL EMPIRE" : "FUTBOL İMPARATORLUĞU") + (d != null && d.optBoolean("demo") ? (en ? " · Local demo" : " · Yerel demo") : ""));
                v.setTextViewText(R.id.w_info, has ? d.optString("comp") + (d.optInt("round") > 0 ? " · " + d.optInt("round") + (en ? "" : ". Hafta") : "") + " | " + ("home".equals(d.optString("venue")) ? (en ? "Home" : "İç Saha") : (en ? "Away" : "Deplasman")) : "");
                long ko = snapW + (d == null ? 0 : d.optLong("leftMs")); boolean showKo = has && (st.equals("upcoming") || st.equals("lineups")) && d.optLong("leftMs") > 0;
                v.setTextViewText(R.id.w_date, showKo ? new SimpleDateFormat(en ? "EEE d MMM HH:mm" : "EEE d MMM · HH:mm", Locale.getDefault()).format(new Date(ko)) + (d.optString("gameDate").length() > 0 ? (en ? "  ·  in-game " : "  ·  oyun içi ") + d.optString("gameDate") : "") : "");
                v.setTextViewText(R.id.w_prep_l, en ? "Preparation" : "Hazırlık"); v.setTextViewText(R.id.w_prep, has && d.optString("prep").length() > 0 ? d.optString("prep") : "—");
                v.setTextViewText(R.id.w_fit_l, en ? "Fitness" : "Kondisyon"); int fit = d == null ? -1 : d.optInt("fit", -1); v.setTextViewText(R.id.w_fit, fit >= 0 ? "%" + fit : "—"); v.setTextColor(R.id.w_fit, fit >= 60 || fit < 0 ? GREEN : WARN);
                v.setTextViewText(R.id.w_trn_l, en ? "Training" : "Antrenman"); v.setTextViewText(R.id.w_trn, d == null ? "—" : String.valueOf(d.optInt("training", 0)));
                v.setTextViewText(R.id.w_upd, d == null ? (en ? "Match info unavailable" : "Maç bilgisi alınamadı") : (en ? "Last update " : "Son güncelleme ") + hm(snapW) + (stale ? (en ? " (old)" : " (eski)") : ""));
                v.setOnClickPendingIntent(R.id.w_box_prep, open(c, id * 10 + 3, "prep", fx)); v.setOnClickPendingIntent(R.id.w_box_fit, open(c, id * 10 + 3, "prep", fx)); v.setOnClickPendingIntent(R.id.w_box_trn, open(c, id * 10 + 4, "training", fx));
                v.setOnClickPendingIntent(R.id.w_refresh, bcast(c, id * 10 + 5, ACTION_REFRESH));
            }
        }
        PendingIntent main = open(c, id * 10 + 1, to, fx); v.setOnClickPendingIntent(R.id.w_root, main); v.setOnClickPendingIntent(R.id.w_cta, open(c, id * 10 + 2, to, fx));
        mgr.updateAppWidget(id, v);
        // Tek, kesin olmayan (izin gerektirmeyen) uyandırma: sayaç sıfıra varınca widget'ı "Doğrula" durumuna çevirir. Her saniye alarm/exact alarm yok.
        try { if (left > 0 && left < 48L * 3600_000L && (st.equals("upcoming") || st.equals("lineups"))) { AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE); if (am != null) am.set(AlarmManager.RTC, nowW + left + 1500, bcast(c, 7001, ACTION_TICK)); } } catch (Throwable ignored) { }
    }
}
