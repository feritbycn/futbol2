package com.futbolimparatorlugu.app;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Web → widget köprüsü. Yalnız önceden belirlenmiş alanlar saklanır (uzunluk sınırlı); bilinmeyen alanlar yok sayılır. */
@CapacitorPlugin(name = "NextMatchWidget")
public class NextMatchWidgetPlugin extends Plugin {
    private static String cut(String s, int n) { return s == null ? "" : (s.length() > n ? s.substring(0, n) : s); }

    @PluginMethod public void update(PluginCall call) {
        try {
            JSObject o = new JSObject();
            o.put("has", call.getBoolean("has", false)); o.put("ready", call.getBoolean("ready", false));
            o.put("home", cut(call.getString("home"), 40)); o.put("away", cut(call.getString("away"), 40)); o.put("mine", "away".equals(call.getString("mine")) ? "away" : "home");
            o.put("comp", cut(call.getString("comp"), 24)); o.put("round", call.getInt("round", 0)); o.put("lang", "en".equals(call.getString("lang")) ? "en" : "tr");
            Long k = call.getData().has("kickoffMs") ? call.getData().getLong("kickoffMs") : 0L; o.put("kickoffMs", k == null ? 0L : k);
            Context c = getContext();
            c.getSharedPreferences(NextMatchWidgetProvider.PREFS, Context.MODE_PRIVATE).edit().putString(NextMatchWidgetProvider.KEY, o.toString()).apply();
            NextMatchWidgetProvider.refreshAll(c);
            call.resolve();
        } catch (Exception e) { call.reject("widget_update_failed"); }
    }
}
