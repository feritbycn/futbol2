package com.futbolimparatorlugu.app;

import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.graphics.Color;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/** Tam ekran yatay: edge-to-edge + kalıcı "immersive sticky" (sistem çubukları gizli; kenardan kaydırınca geçici görünür, kendiliğinden saklanır).
 *  Odak/resume/klavye/yön değişimlerinde yeniden uygulanır. Sistem geri hareketi ve erişilebilirlik bozulmaz. */
public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NextMatchWidgetPlugin.class); // V4.0.2: ana ekran widget köprüsü
        registerPlugin(AppUpdatePlugin.class); // V4.3.167: Play uygulama içi güncelleme
        registerPlugin(PlayBillingPlugin.class); // V4.3.154: Google Play Faturalandırma köprüsü
        registerPlugin(PlayIntegrityPlugin.class); // V4.3.248: Google Play Integrity
        super.onCreate(savedInstanceState);
        Window w = getWindow();
        w.setBackgroundDrawableResource(R.color.gameNavy);
        WindowCompat.setDecorFitsSystemWindows(w, false);
        w.setStatusBarColor(Color.parseColor("#081326"));
        w.setNavigationBarColor(Color.parseColor("#081326"));
        try { getBridge().getWebView().setBackgroundColor(Color.parseColor("#081326")); getBridge().getWebView().addJavascriptInterface(new IntegrityGuard(this), "FIGuard"); } catch (Exception ignored) { }
        applyImmersive();
        // Açılışta çubuk/çentik ölçüleri geç oturabilir: gecikmeli yeniden uygula + WebView'i yeniden yerleştir
        for (int d : new int[]{300, 900, 1800, 3000}) w.getDecorView().postDelayed(() -> { applyImmersive(); try { getBridge().getWebView().requestLayout(); } catch (Exception ignored) { } }, d);
        // Çubuklar geçici görününce (kenar kaydırma) bir süre sonra yeniden gizle
        w.getDecorView().setOnSystemUiVisibilityChangeListener(v -> w.getDecorView().postDelayed(this::applyImmersive, 2500));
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
