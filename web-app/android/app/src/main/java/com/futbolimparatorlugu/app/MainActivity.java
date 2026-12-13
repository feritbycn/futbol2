package com.futbolimparatorlugu.app;

import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.graphics.Color;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintWriter;
import java.io.StringWriter;

/** Tam ekran yatay: edge-to-edge + kalıcı "immersive sticky" (sistem çubukları gizli; kenardan kaydırınca geçici görünür, kendiliğinden saklanır).
 *  Odak/resume/klavye/yön değişimlerinde yeniden uygulanır. Sistem geri hareketi ve erişilebilirlik bozulmaz. */
public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        installCrashCapture();
        super.onCreate(savedInstanceState);
        Window w = getWindow();
        w.setBackgroundDrawableResource(R.color.gameNavy);
        WindowCompat.setDecorFitsSystemWindows(w, false);
        w.setStatusBarColor(Color.parseColor("#081326"));
        w.setNavigationBarColor(Color.parseColor("#081326"));
        try { getBridge().getWebView().setBackgroundColor(Color.parseColor("#081326")); } catch (Exception ignored) { }
        applyImmersive();
        // Açılışta çubuk/çentik ölçüleri geç oturabilir: gecikmeli yeniden uygula + WebView'i yeniden yerleştir
        for (int d : new int[]{300, 900, 1800, 3000}) w.getDecorView().postDelayed(() -> { applyImmersive(); try { getBridge().getWebView().requestLayout(); } catch (Exception ignored) { } }, d);
        // Çubuklar geçici görününce (kenar kaydırma) bir süre sonra yeniden gizle
        w.getDecorView().setOnSystemUiVisibilityChangeListener(v -> w.getDecorView().postDelayed(this::applyImmersive, 2500));
        w.getDecorView().postDelayed(this::showPreviousCrash, 1200);
    }

    /** Çökme raporu: yakalanmamış Java hatasını dosyaya yazar; sonraki açılışta (WebView çökse bile) yerel bir pencerede gösterir. Yalnız bu cihazda kalır, kendiliğinden gönderilmez. */
    private void installCrashCapture() {
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
            try {
                StringWriter sw = new StringWriter(); e.printStackTrace(new PrintWriter(sw));
                getSharedPreferences("fi_crash", MODE_PRIVATE).edit().putString("java", "Java hatası (" + t.getName() + ") " + new java.util.Date() + "\n" + sw).commit();
            } catch (Throwable ignored) { }
            if (prev != null) prev.uncaughtException(t, e);
        });
    }

    private String readOwnCrashLog() {
        try {
            Process p = Runtime.getRuntime().exec(new String[]{"logcat", "-d", "-b", "crash,main", "-t", "400", "*:W"});
            BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream())); StringBuilder sb = new StringBuilder(); String ln;
            while ((ln = r.readLine()) != null) { if (ln.contains("FATAL") || ln.contains("Fatal signal") || ln.contains("AndroidRuntime") || ln.contains("RenderProcessGone") || ln.contains("Chromium") && ln.contains("crash") || ln.contains("OutOfMemory") || ln.contains("chromium") && ln.contains("F/")) sb.append(ln).append('\n'); if (sb.length() > 3500) break; }
            return sb.toString();
        } catch (Throwable ignored) { return ""; }
    }

    private void showPreviousCrash() {
        try {
            SharedPreferences sp = getSharedPreferences("fi_crash", MODE_PRIVATE);
            String java = sp.getString("java", ""); String log = readOwnCrashLog();
            String all = (java.isEmpty() ? "" : java + "\n") + log; if (all.trim().isEmpty()) return;
            int h = all.hashCode(); if (sp.getInt("shown", 0) == h) return; sp.edit().remove("java").putInt("shown", h).apply();
            final String txt = "Futbol İmparatorluğu çökme raporu\nSürüm: " + android.os.Build.MODEL + " / Android " + android.os.Build.VERSION.RELEASE + "\n\n" + all;
            new AlertDialog.Builder(this).setTitle("Önceki çalışma hata verdi").setMessage(txt.length() > 2500 ? txt.substring(0, 2500) : txt)
                .setPositiveButton("Paylaş", (d, i) -> { Intent it = new Intent(Intent.ACTION_SEND); it.setType("text/plain"); it.putExtra(Intent.EXTRA_TEXT, txt); startActivity(Intent.createChooser(it, "Raporu gönder")); })
                .setNeutralButton("Kopyala", (d, i) -> { ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE); if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("crash", txt)); })
                .setNegativeButton("Kapat", null).show();
        } catch (Throwable ignored) { }
    }

    private void applyImmersive() {
        Window w = getWindow();
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
        if (c == null) return;
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override public void onResume() {
        super.onResume(); applyImmersive();
        // Arka plandan dönüşte WebView kaydırma/yerleşim ofsetini sıfırla (sağa-sola kayma önlemi)
        try { final android.webkit.WebView wv = getBridge().getWebView(); wv.post(() -> { wv.scrollTo(0, 0); wv.requestLayout(); }); wv.postDelayed(() -> { wv.scrollTo(0, 0); wv.requestLayout(); }, 700); } catch (Exception ignored) { }
    }
    @Override public void onWindowFocusChanged(boolean hasFocus) { super.onWindowFocusChanged(hasFocus); if (hasFocus) applyImmersive(); }
}
