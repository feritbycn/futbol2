package com.futbolimparatorlugu.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.SystemClock;

/** Sıfır anı uyandırması ve 4x3 yenile simgesi. Alıcıda ağ işi YOK: yalnız önbellekten yeniden çizer. Yenile tuşu 5 sn debounce'lu. */
public class WidgetTickReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        String a = i == null ? null : i.getAction();
        if (WidgetRenderer.ACTION_REFRESH.equals(a)) { SharedPreferences sp = c.getSharedPreferences(WidgetRenderer.PREFS, Context.MODE_PRIVATE); long n = SystemClock.elapsedRealtime(); if (n - sp.getLong("lastRefresh", -10_000) < 5_000) return; sp.edit().putLong("lastRefresh", n).apply(); }
        WidgetRenderer.refreshAll(c);
    }
}
