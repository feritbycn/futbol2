package com.futbolimparatorlugu.app;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import android.os.Debug;
import android.webkit.JavascriptInterface;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.security.MessageDigest;
import org.json.JSONArray;
import org.json.JSONObject;

/** Cihaz bütünlük taraması (JS'e "FIGuard.scan()" olarak açılır). Bu bir CAYDIRICIDIR: kök/hook sahibi saldırgan bunu atlayabilir; asıl koruma sunucu doğrulamasıdır.
 *  Dönen bayraklar: patcher:* (Lucky Patcher/oyun hileleri), guardian (bellek düzenleyici), hook:* (Xposed/Frida/VirtualApp), root, tamper_apk (hata ayıklanabilir derleme), sig (APK imza özeti). */
public class IntegrityGuard {
    private final Context ctx;
    public IntegrityGuard(Context c) { this.ctx = c.getApplicationContext(); }
    private static final String[] PATCHER = {"com.dimonvideo.luckypatcher", "com.chelpus.lackypatch", "com.android.vending.billing.InAppBillingService.COIN", "com.android.vending.billing.InAppBillingService.LUCK", "com.android.vending.billing.InAppBillingService.CLON", "com.forpda.lp", "org.sbtools.gamehack", "com.cih.game_cih", "cn.mc1.sbtool", "com.gameguardian.gg"};
    private static final String[] HOOK = {"de.robv.android.xposed.installer", "org.lsposed.manager", "io.va.exposed", "com.lbe.parallel.intl", "com.excelliance.dualaid"};
    private static final String[] ROOT = {"com.topjohnwu.magisk", "eu.chainfire.supersu", "com.koushikdutta.superuser", "me.weishu.kernelsu"};
    private boolean has(String pkg) { try { ctx.getPackageManager().getPackageInfo(pkg, 0); return true; } catch (Throwable e) { return false; } }
    /** Destek talebi için cihaz bilgisi (model, üretici, Android sürümü). Kimlik/parola/konum içermez. */
    @JavascriptInterface public String info() {
        JSONObject o = new JSONObject();
        try {
            o.put("model", Build.MODEL); o.put("manufacturer", Build.MANUFACTURER); o.put("brand", Build.BRAND); o.put("device", Build.DEVICE);
            o.put("os", "Android " + Build.VERSION.RELEASE); o.put("sdk", Build.VERSION.SDK_INT);
            try { o.put("pkg", ctx.getPackageName()); o.put("build", ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0).versionName); } catch (Throwable e) { /* */ }
        } catch (Throwable e) { /* */ }
        return o.toString();
    }
    @JavascriptInterface public String scan() {
        JSONArray f = new JSONArray(); JSONObject o = new JSONObject();
        try {
            for (String p : PATCHER) if (has(p)) { f.put(p.contains("gameguardian") ? "guardian" : "patcher:" + p.substring(Math.max(0, p.lastIndexOf('.') + 1))); }
            for (String p : HOOK) if (has(p)) f.put("hook:" + p.substring(Math.max(0, p.lastIndexOf('.') + 1)));
            boolean root = Build.TAGS != null && Build.TAGS.contains("test-keys");
            for (String path : new String[]{"/system/bin/su", "/system/xbin/su", "/sbin/su", "/system/app/Superuser.apk", "/data/local/bin/su", "/data/local/xbin/su"}) if (new File(path).exists()) root = true;
            for (String p : ROOT) if (has(p)) root = true;
            if (root) f.put("root");
            if ((ctx.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0 || Debug.isDebuggerConnected()) f.put("tamper_apk");
            try (BufferedReader r = new BufferedReader(new FileReader("/proc/self/maps"))) { String ln; int n = 0; while ((ln = r.readLine()) != null && n++ < 12000) { String l = ln.toLowerCase(); if (l.contains("frida") || l.contains("gum-js")) { f.put("hook:frida"); break; } if (l.contains("xposed") || l.contains("substrate")) { f.put("hook:xposed"); break; } if (l.contains("/lspd/") || l.contains("liblspd") || l.contains("libriru_")) { f.put("hook:lsposed"); break; } } } catch (Throwable ignored) { }
            // V4.3.248: sürece bağlı izleyici (hata ayıklayıcı / bellek aracı). Yalnız SİNYALDİR, oyunu engellemez.
            try (BufferedReader r = new BufferedReader(new FileReader("/proc/self/status"))) { String ln; while ((ln = r.readLine()) != null) if (ln.startsWith("TracerPid:")) { if (!"0".equals(ln.substring(10).trim())) f.put("debug"); break; } } catch (Throwable ignored) { }
            try { Signature[] sg = Build.VERSION.SDK_INT >= 28 ? ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES).signingInfo.getApkContentsSigners() : ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), PackageManager.GET_SIGNATURES).signatures;
                if (sg != null && sg.length > 0) { byte[] d = MessageDigest.getInstance("SHA-256").digest(sg[0].toByteArray()); StringBuilder sb = new StringBuilder(); for (int i = 0; i < 8; i++) sb.append(String.format("%02x", d[i])); o.put("sig", sb.toString()); } } catch (Throwable ignored) { }
            o.put("flags", f);
        } catch (Throwable ignored) { try { o.put("flags", f); } catch (Throwable x) { } }
        return o.toString();
    }
}
