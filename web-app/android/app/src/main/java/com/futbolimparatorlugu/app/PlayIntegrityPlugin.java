package com.futbolimparatorlugu.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.integrity.IntegrityManager;
import com.google.android.play.core.integrity.IntegrityManagerFactory;
import com.google.android.play.core.integrity.IntegrityTokenRequest;

/** V4.3.248 — Google Play Integrity (klasik istek): request({nonce, project?}) → {token}. Belirteç burada çözülmez; sunucu Google üzerinden doğrular. */
@CapacitorPlugin(name = "PlayIntegrity")
public class PlayIntegrityPlugin extends Plugin {
    @PluginMethod
    public void request(final PluginCall call) {
        final String nonce = call.getString("nonce"); if (nonce == null || nonce.length() < 16 || nonce.length() > 500) { call.reject("invalid"); return; }
        try {
            IntegrityManager m = IntegrityManagerFactory.create(getContext().getApplicationContext());
            IntegrityTokenRequest.Builder b = IntegrityTokenRequest.builder().setNonce(nonce);
            String project = call.getString("project"); if (project != null && project.matches("\\d{4,18}")) b.setCloudProjectNumber(Long.parseLong(project));
            m.requestIntegrityToken(b.build())
                .addOnSuccessListener(r -> { JSObject o = new JSObject(); o.put("token", r.token()); call.resolve(o); })
                .addOnFailureListener(e -> call.reject("unavailable"));
        } catch (Throwable e) { call.reject("unavailable"); }
    }
}
