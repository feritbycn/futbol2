package com.futbolimparatorlugu.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.InstallState;
import com.google.android.play.core.install.InstallStateUpdatedListener;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.InstallStatus;
import com.google.android.play.core.install.model.UpdateAvailability;

/** V4.3.167 — Google Play uygulama içi (FLEXIBLE) güncelleme köprüsü: oyun açılırken yeni sürüm varsa arka planda indirilir.
 *  İstemci sözleşmesi (appUpdate.ts):
 *    check() → {available:boolean, flexible:boolean, status:string}
 *    start() → indirmeyi başlatır (Play onay penceresi); ilerleme "progress" olayı: {status, done, total} (bayt)
 *    immediate() → zorunlu tam ekran akış; store() → Play sayfası; "resumed" olayı → uygulamaya dönüş
 *    complete() → indirilen güncellemeyi kurar (uygulama yeniden başlar)
 *  Yan yüklenmiş/Play dışı sürümlerde "available:false" döner; oyun akışı etkilenmez. */
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {
    private AppUpdateManager mgr;
    private InstallStateUpdatedListener listener;

    private AppUpdateManager mgr() { if (mgr == null) mgr = AppUpdateManagerFactory.create(getContext()); return mgr; }

    @PluginMethod
    public void check(final PluginCall call) {
        try {
            mgr().getAppUpdateInfo().addOnSuccessListener((AppUpdateInfo info) -> {
                JSObject r = new JSObject();
                boolean avail = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE;
                r.put("available", avail);
                r.put("flexible", info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE));
                r.put("immediate", info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE));
                r.put("resume", info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS);
                r.put("status", info.installStatus() == InstallStatus.DOWNLOADED ? "downloaded" : (avail ? "available" : "none"));
                call.resolve(r);
            }).addOnFailureListener((Exception e) -> { JSObject r = new JSObject(); r.put("available", false); r.put("flexible", false); r.put("status", "error"); call.resolve(r); });
        } catch (Exception e) { JSObject r = new JSObject(); r.put("available", false); r.put("flexible", false); r.put("status", "error"); call.resolve(r); }
    }

    @PluginMethod
    public void start(final PluginCall call) {
        try {
            final Activity act = getActivity();
            mgr().getAppUpdateInfo().addOnSuccessListener((AppUpdateInfo info) -> {
                try {
                    if (info.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE || !info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) { call.reject("not_available"); return; }
                    if (listener != null) mgr().unregisterListener(listener);
                    listener = (InstallState st) -> {
                        JSObject o = new JSObject();
                        int s = st.installStatus();
                        o.put("done", st.bytesDownloaded());
                        o.put("total", st.totalBytesToDownload());
                        o.put("status", s == InstallStatus.DOWNLOADED ? "downloaded" : s == InstallStatus.DOWNLOADING ? "downloading" : s == InstallStatus.FAILED ? "failed" : s == InstallStatus.CANCELED ? "canceled" : s == InstallStatus.INSTALLED ? "installed" : "pending");
                        notifyListeners("progress", o);
                    };
                    mgr().registerListener(listener);
                    mgr().startUpdateFlowForResult(info, act, AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build(), 7167);
                    call.resolve();
                } catch (Exception e) { call.reject("failed"); }
            }).addOnFailureListener((Exception e) -> call.reject("failed"));
        } catch (Exception e) { call.reject("failed"); }
    }

    /** V4.3.233: zorunlu (IMMEDIATE) akış — Play tam ekran indirir, kurar ve uygulamayı yeniden açar. Yarım kalan akış da buradan sürer. */
    @PluginMethod
    public void immediate(final PluginCall call) {
        try {
            final Activity act = getActivity();
            mgr().getAppUpdateInfo().addOnSuccessListener((AppUpdateInfo info) -> {
                try {
                    int a = info.updateAvailability();
                    boolean resume = a == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS;
                    if (!resume && (a != UpdateAvailability.UPDATE_AVAILABLE || !info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE))) { call.reject("not_available"); return; }
                    mgr().startUpdateFlowForResult(info, act, AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build(), 7168);
                    call.resolve();
                } catch (Exception e) { call.reject("failed"); }
            }).addOnFailureListener((Exception e) -> call.reject("failed"));
        } catch (Exception e) { call.reject("failed"); }
    }

    /** Oyunun Google Play sayfası (Play uygulaması yoksa tarayıcı). */
    @PluginMethod
    public void store(final PluginCall call) {
        String id = getContext().getPackageName();
        try { getActivity().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + id)).setPackage("com.android.vending")); call.resolve(); }
        catch (Exception e) {
            try { getActivity().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + id))); call.resolve(); } catch (Exception e2) { call.reject("failed"); }
        }
    }

    /** Play penceresinden dönüş: istemci güncelleme durumunu yeniden sorar. */
    @Override
    protected void handleOnResume() { super.handleOnResume(); notifyListeners("resumed", new JSObject()); }

    @PluginMethod
    public void complete(final PluginCall call) {
        try { mgr().completeUpdate(); call.resolve(); } catch (Exception e) { call.reject("failed"); }
    }
}
