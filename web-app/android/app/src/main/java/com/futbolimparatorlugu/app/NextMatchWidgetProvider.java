package com.futbolimparatorlugu.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** V4.0.2: "Sonraki maç" ana ekran widget'ı. Veri uygulama tarafından (NextMatchWidgetPlugin) SharedPreferences'a yazılır;
 *  widget yalnız gösterir. Dokununca futbolimp://match açılır (Maçlar sekmesi). 24 saatten az kalınca canlı geri sayım (Chronometer, API 24+). */
public class NextMatchWidgetProvider extends AppWidgetProvider {
    static final String PREFS = "fi_widget", KEY = "data";

    @Override public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) { for (int id : ids) render(ctx, mgr, id); }
    @Override public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager mgr, int id, android.os.Bundle o) { render(ctx, mgr, id); }

    static void refreshAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, NextMatchWidgetProvider.class));
        for (int id : ids) render(ctx, mgr, id);
    }

    static void render(Context ctx, AppWidgetManager mgr, int id) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_next_match);
        JSONObject d = null;
        try { String j = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null); if (j != null) d = new JSONObject(j); } catch (Exception ignored) { }
        boolean en = d != null && "en".equals(d.optString("lang"));
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("futbolimp://match")).setPackage(ctx.getPackageName()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(ctx, 4021, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        v.setTextViewText(R.id.w_label, en ? "NEXT MATCH" : "SONRAKİ MAÇ");
        v.setViewVisibility(R.id.w_chrono, View.GONE); v.setViewVisibility(R.id.w_count, View.VISIBLE);
        if (d == null || !d.optBoolean("has")) {
            v.setTextViewText(R.id.w_home, en ? "No upcoming match" : "Yaklaşan maç yok"); v.setTextViewText(R.id.w_away, ""); v.setViewVisibility(R.id.w_vs, View.GONE);
            v.setTextViewText(R.id.w_comp, ""); v.setTextViewText(R.id.w_date, en ? "Open the game" : "Oyunu aç"); v.setTextViewText(R.id.w_count, "—");
            mgr.updateAppWidget(id, v); return;
        }
        v.setViewVisibility(R.id.w_vs, View.VISIBLE);
        boolean mineHome = "home".equals(d.optString("mine"));
        v.setTextViewText(R.id.w_home, d.optString("home")); v.setTextViewText(R.id.w_away, d.optString("away"));
        v.setTextColor(R.id.w_home, mineHome ? 0xFFF6DC8E : 0xFFFFFFFF); v.setTextColor(R.id.w_away, mineHome ? 0xFFFFFFFF : 0xFFF6DC8E);
        v.setTextViewText(R.id.w_comp, d.optString("comp") + " · " + (en ? "Wk " : "Hf ") + d.optInt("round"));
        long k = d.optLong("kickoffMs"), now = System.currentTimeMillis();
        if (d.optBoolean("ready") || k <= 0) { v.setTextViewText(R.id.w_date, en ? "Match day" : "Maç günü"); v.setTextViewText(R.id.w_count, en ? "Ready" : "Hazır"); }
        else {
            long left = k - now;
            v.setTextViewText(R.id.w_date, new SimpleDateFormat(en ? "EEE d MMM · HH:mm" : "EEE d MMM · HH:mm", en ? Locale.ENGLISH : new Locale("tr")).format(new Date(k)));
            if (left <= 0) v.setTextViewText(R.id.w_count, en ? "Kick-off" : "Maç saati");
            else if (left < 86_400_000L && Build.VERSION.SDK_INT >= 24) {
                v.setViewVisibility(R.id.w_count, View.GONE); v.setViewVisibility(R.id.w_chrono, View.VISIBLE);
                v.setChronometerCountDown(R.id.w_chrono, true); v.setChronometer(R.id.w_chrono, SystemClock.elapsedRealtime() + left, null, true);
            } else {
                long m = left / 60_000, dd = m / 1440, hh = (m % 1440) / 60, mm = m % 60;
                v.setTextViewText(R.id.w_count, dd > 0 ? (en ? dd + "d " + hh + "h" : dd + " gün " + hh + " sa") : (hh + ":" + (mm < 10 ? "0" : "") + mm));
            }
        }
        mgr.updateAppWidget(id, v);
    }
}
