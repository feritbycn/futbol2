package com.futbolimparatorlugu.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Basit yerel rapor ekranı (WebView kullanmaz). Paylaş / Kopyala / Oyuna devam. */
public class CrashReportActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        final String txt = getIntent().getStringExtra("txt") == null ? "" : getIntent().getStringExtra("txt");
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setBackgroundColor(Color.parseColor("#081326")); root.setPadding(32, 48, 32, 32);
        TextView h = new TextView(this); h.setText("Önceki çalışma hata verdi"); h.setTextColor(Color.parseColor("#FFD36B")); h.setTextSize(20); root.addView(h);
        ScrollView sv = new ScrollView(this); TextView t = new TextView(this); t.setText(txt); t.setTextColor(Color.WHITE); t.setTextSize(12); t.setTextIsSelectable(true); sv.addView(t);
        root.addView(sv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        LinearLayout row = new LinearLayout(this); row.setOrientation(LinearLayout.HORIZONTAL);
        Button s = new Button(this); s.setText("Paylaş"); s.setOnClickListener(v -> { Intent it = new Intent(Intent.ACTION_SEND); it.setType("text/plain"); it.putExtra(Intent.EXTRA_TEXT, txt); startActivity(Intent.createChooser(it, "Raporu gönder")); });
        Button c = new Button(this); c.setText("Kopyala"); c.setOnClickListener(v -> { ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE); if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("crash", txt)); });
        Button k = new Button(this); k.setText("Kapat"); k.setOnClickListener(v -> finish());
        for (Button x : new Button[]{s, c, k}) row.addView(x, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        root.addView(row); setContentView(root);
    }
}
