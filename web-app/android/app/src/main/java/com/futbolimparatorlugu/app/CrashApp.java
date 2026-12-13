package com.futbolimparatorlugu.app;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.app.Application;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.util.List;

/** Çökme raporu: Application düzeyinde çalışır (MainActivity/WebView açılmadan çökse bile). Yakalanmamış Java hatasını ve Android'in
 *  kendi "süreç çıkış nedeni" kaydını (çökme, yerel çökme, bellek, ANR) saklar; sonraki açılışta ayrı bir rapor ekranı gösterir.
 *  Hiçbir şey kendiliğinden gönderilmez. */
public class CrashApp extends Application {
    @Override public void onCreate() {
        super.onCreate();
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
            try {
                StringWriter sw = new StringWriter(); e.printStackTrace(new PrintWriter(sw));
                getSharedPreferences("fi_crash", MODE_PRIVATE).edit().putString("java", "Java hatası (" + t.getName() + ") " + new java.util.Date() + "\n" + sw).commit();
            } catch (Throwable ignored) { }
            if (prev != null) prev.uncaughtException(t, e);
        });
        try { checkPending(); } catch (Throwable ignored) { }
    }

    private void checkPending() {
        SharedPreferences sp = getSharedPreferences("fi_crash", MODE_PRIVATE);
        StringBuilder sb = new StringBuilder(); String java = sp.getString("java", "");
        if (!java.isEmpty()) sb.append(java).append('\n');
        if (Build.VERSION.SDK_INT >= 30) {
            ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
            List<ApplicationExitInfo> l = am == null ? null : am.getHistoricalProcessExitReasons(getPackageName(), 0, 5);
            long seen = sp.getLong("exitSeen", 0); long newest = seen;
            if (l != null) for (ApplicationExitInfo x : l) {
                if (x.getTimestamp() <= seen) continue; newest = Math.max(newest, x.getTimestamp());
                int r = x.getReason(); if (r == ApplicationExitInfo.REASON_EXIT_SELF || r == ApplicationExitInfo.REASON_USER_REQUESTED || r == ApplicationExitInfo.REASON_USER_STOPPED || r == ApplicationExitInfo.REASON_DEPENDENCY_DIED) continue;
                sb.append("Çıkış nedeni: ").append(name(r)).append(" (kod ").append(r).append(", durum ").append(x.getStatus()).append(")\n")
                  .append("Zaman: ").append(new java.util.Date(x.getTimestamp())).append("\nSüreç: ").append(x.getProcessName()).append("\nAçıklama: ").append(x.getDescription()).append("\nBellek PSS/RSS KB: ").append(x.getPss()).append('/').append(x.getRss()).append("\n\n");
            }
            sp.edit().putLong("exitSeen", newest).apply();
        }
        if (sb.length() == 0) return;
        sp.edit().remove("java").apply();
        final String txt = "Futbol İmparatorluğu çökme raporu\nCihaz: " + Build.MANUFACTURER + " " + Build.MODEL + " / Android " + Build.VERSION.RELEASE + "\n\n" + sb;
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            Intent it = new Intent(this, CrashReportActivity.class); it.putExtra("txt", txt.length() > 6000 ? txt.substring(0, 6000) : txt); it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { startActivity(it); } catch (Throwable ignored) { }
        }, 700);
    }

    private static String name(int r) {
        switch (r) { case 4: return "JAVA_CRASH"; case 5: return "NATIVE_CRASH"; case 6: return "ANR"; case 3: return "LOW_MEMORY"; case 2: return "SIGNALED/KILLED"; case 7: return "INITIALIZATION_FAILURE"; case 8: return "PERMISSION_CHANGE"; case 9: return "EXCESSIVE_RESOURCE_USAGE"; case 10: return "USER/OTHER"; default: return "DİĞER(" + r + ")"; }
    }
}
