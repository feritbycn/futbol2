package com.futbolimparatorlugu.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.os.SystemClock;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;

/** Web → widget köprüsü. Yalnız önceden belirlenmiş alanlar, uzunluk sınırlı; oturum anahtarı, posta adresi ve bakiye ALINMAZ. Armalar uygulama özel dizinine yazılır. */
@CapacitorPlugin(name = "NextMatchWidget")
public class NextMatchWidgetPlugin extends Plugin {
    private static String cut(String s, int n) { return s == null ? "" : (s.length() > n ? s.substring(0, n) : s); }
    private static final String[] STATES = {"login", "none", "upcoming", "lineups", "ready", "live", "finished"};

    @PluginMethod public void update(PluginCall call) {
        try {
            Context c = getContext(); String state = call.getString("state", "none"); boolean okState = false; for (String s : STATES) if (s.equals(state)) okState = true; if (!okState) state = "none";
            JSObject o = new JSObject(); o.put("state", state); o.put("owner", cut(call.getString("owner"), 16)); o.put("demo", call.getBoolean("demo", false)); o.put("lang", "en".equals(call.getString("lang")) ? "en" : "tr");
            o.put("fixtureId", cut(call.getString("fixtureId"), 64).replaceAll("[^A-Za-z0-9_.:-]", ""));
            for (String k : new String[]{"home", "away"}) o.put(k, cut(call.getString(k), 40)); for (String k : new String[]{"hs", "as"}) o.put(k, cut(call.getString(k), 6));
            o.put("mine", "away".equals(call.getString("mine")) ? "away" : "home"); o.put("venue", cut(call.getString("venue"), 5)); o.put("comp", cut(call.getString("comp"), 24)); o.put("gameDate", cut(call.getString("gameDate"), 24)); o.put("prep", cut(call.getString("prep"), 8));
            o.put("round", call.getInt("round", 0)); o.put("fit", call.getInt("fit", -1)); o.put("training", call.getInt("training", 0)); o.put("hScore", call.getInt("hScore", 0)); o.put("aScore", call.getInt("aScore", 0)); o.put("minute", call.getInt("minute", 0)); o.put("ht", call.getBoolean("ht", false));
            o.put("hGen", call.getData().optDouble("hGen", 0)); o.put("aGen", call.getData().optDouble("aGen", 0)); o.put("leftMs", Math.max(0L, call.getData().optLong("leftMs", 0)));
            String hp = call.getString("hPng"), ap = call.getString("aPng"); if (hp != null && hp.length() > 0 && hp.length() < 200_000) write(c, "h", hp); if (ap != null && ap.length() > 0 && ap.length() < 200_000) write(c, "a", ap);
            c.getSharedPreferences(WidgetRenderer.PREFS, Context.MODE_PRIVATE).edit().putString("data", o.toString()).putLong("snapElapsed", SystemClock.elapsedRealtime()).putLong("snapWall", System.currentTimeMillis()).apply();
            WidgetRenderer.refreshAll(c); call.resolve();
        } catch (Exception e) { call.reject("widget_update_failed"); }
    }
    private void write(Context c, String n, String b64) { try (FileOutputStream f = new FileOutputStream(new File(c.getFilesDir(), "wg_" + n + ".png"))) { f.write(Base64.decode(b64, Base64.DEFAULT)); } catch (Exception ignored) { } }

    /** Çıkış / hesap değişimi: önceki kişinin snapshot'ı, armaları ve bekleyen veri silinir. */
    @PluginMethod public void clear(PluginCall call) {
        Context c = getContext(); c.getSharedPreferences(WidgetRenderer.PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        new File(c.getFilesDir(), "wg_h.png").delete(); new File(c.getFilesDir(), "wg_a.png").delete(); WidgetRenderer.refreshAll(c); call.resolve();
    }

    @PluginMethod public void status(PluginCall call) {
        Context c = getContext(); AppWidgetManager m = AppWidgetManager.getInstance(c); JSObject counts = new JSObject();
        counts.put("2x2", m.getAppWidgetIds(new ComponentName(c, Widget2x2Provider.class)).length); counts.put("4x2", m.getAppWidgetIds(new ComponentName(c, Widget4x2Provider.class)).length); counts.put("4x3", m.getAppWidgetIds(new ComponentName(c, Widget4x3Provider.class)).length);
        JSObject r = new JSObject(); r.put("supported", true); r.put("pinSupported", Build.VERSION.SDK_INT >= 26 && m.isRequestPinAppWidgetSupported()); r.put("counts", counts); r.put("updatedAt", c.getSharedPreferences(WidgetRenderer.PREFS, Context.MODE_PRIVATE).getLong("snapWall", 0)); call.resolve(r);
    }

    /** Kullanıcı onayıyla ana ekrana sabitleme isteği (launcher kendi onay penceresini gösterir). Desteklenmiyorsa web uzun-bas yolunu anlatır. */
    @PluginMethod public void pin(PluginCall call) {
        Context c = getContext(); String kind = call.getString("kind", "4x2"); Class<?> cls = "2x2".equals(kind) ? Widget2x2Provider.class : "4x3".equals(kind) ? Widget4x3Provider.class : Widget4x2Provider.class; JSObject r = new JSObject();
        try { AppWidgetManager m = AppWidgetManager.getInstance(c); if (Build.VERSION.SDK_INT >= 26 && m.isRequestPinAppWidgetSupported()) { r.put("ok", m.requestPinAppWidget(new ComponentName(c, cls), null, null)); } else { r.put("ok", false); r.put("reason", "unsupported"); } } catch (Throwable t) { r.put("ok", false); r.put("reason", "error"); }
        call.resolve(r);
    }
}
