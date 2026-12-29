package com.futbolimparatorlugu.app;

import android.app.Activity;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** V4.3.154 — Google Play Faturalandırma köprüsü (tek seferlik ürünler). İstemci sözleşmesi (playBilling.ts):
 *  queryProducts({ids}) → {products:[{id, priceText, priceMicros, currency}]}   (fiyatlar YALNIZ Play'den)
 *  purchase({id}) → {token, orderId, sku}  |  reddedilir: "cancelled" | "pending" | "failed"
 *  queryOwned() → {purchases:[{sku, token, orderId}]}  (geri yükleme: tüketilmemiş/onaylanmamış alımlar)
 *  Onay (acknowledge) ve tüketim (consume) SUNUCUDA yapılır (Play Developer API); ödül/hak istemcide verilmez. */
@CapacitorPlugin(name = "PlayBilling")
public class PlayBillingPlugin extends Plugin implements com.android.billingclient.api.PurchasesUpdatedListener {
    private BillingClient client;
    private PluginCall buyCall;

    private void ready(final Runnable ok, final PluginCall call) {
        try {
            if (client == null) {
                client = BillingClient.newBuilder(getContext())
                    .setListener(this)
                    .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                    .build();
            }
            if (client.isReady()) { ok.run(); return; }
            client.startConnection(new BillingClientStateListener() {
                @Override public void onBillingSetupFinished(BillingResult r) { if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) ok.run(); else call.reject("unavailable"); }
                @Override public void onBillingServiceDisconnected() { }
            });
        } catch (Exception e) { call.reject("unavailable"); }
    }

    @PluginMethod
    public void queryProducts(final PluginCall call) {
        final JSArray ids = call.getArray("ids"); if (ids == null || ids.length() == 0) { call.reject("invalid"); return; }
        ready(() -> {
            try {
                List<QueryProductDetailsParams.Product> list = new ArrayList<>();
                for (int i = 0; i < ids.length() && i < 20; i++) list.add(QueryProductDetailsParams.Product.newBuilder().setProductId(ids.getString(i)).setProductType(BillingClient.ProductType.INAPP).build());
                client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(list).build(), (br, qres) -> { List<ProductDetails> details = qres == null ? null : qres.getProductDetailsList(); // Billing 8: sonuç QueryProductDetailsResult
                    JSArray out = new JSArray();
                    if (br.getResponseCode() == BillingClient.BillingResponseCode.OK && details != null) {
                        for (ProductDetails d : details) {
                            ProductDetails.OneTimePurchaseOfferDetails o = d.getOneTimePurchaseOfferDetails(); if (o == null) continue;
                            JSObject p = new JSObject(); p.put("id", d.getProductId()); p.put("priceText", o.getFormattedPrice()); p.put("priceMicros", o.getPriceAmountMicros()); p.put("currency", o.getPriceCurrencyCode()); out.put(p);
                        }
                    }
                    JSObject res = new JSObject(); res.put("products", out); call.resolve(res);
                });
            } catch (Exception e) { call.reject("failed"); }
        }, call);
    }

    @PluginMethod
    public void purchase(final PluginCall call) {
        final String id = call.getString("id"); if (id == null || id.isEmpty()) { call.reject("invalid"); return; }
        final Activity act = getActivity(); if (act == null) { call.reject("failed"); return; }
        ready(() -> {
            try {
                List<QueryProductDetailsParams.Product> list = Collections.singletonList(QueryProductDetailsParams.Product.newBuilder().setProductId(id).setProductType(BillingClient.ProductType.INAPP).build());
                client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(list).build(), (br, qres) -> { List<ProductDetails> details = qres == null ? null : qres.getProductDetailsList(); // Billing 8: sonuç QueryProductDetailsResult
                    if (br.getResponseCode() != BillingClient.BillingResponseCode.OK || details == null || details.isEmpty()) { call.reject("failed"); return; }
                    bridge.saveCall(call); buyCall = call;
                    List<BillingFlowParams.ProductDetailsParams> pl = Collections.singletonList(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details.get(0)).build());
                    act.runOnUiThread(() -> {
                        BillingFlowParams.Builder fb = BillingFlowParams.newBuilder().setProductDetailsParamsList(pl);
                        String account = call.getString("account"); if (account != null && account.matches("[0-9a-f]{64}")) fb.setObfuscatedAccountId(account); // V4.3.248: satın alma bu oyun hesabına bağlanır (sunucu denetler)
                        BillingResult fr = client.launchBillingFlow(act, fb.build());
                        if (fr.getResponseCode() != BillingClient.BillingResponseCode.OK) finishBuy(null, fr.getResponseCode() == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED ? "owned" : "failed");
                    });
                });
            } catch (Exception e) { call.reject("failed"); }
        }, call);
    }

    private void finishBuy(Purchase p, String err) {
        PluginCall c = buyCall; buyCall = null; if (c == null) return;
        if (p != null) { JSObject o = new JSObject(); o.put("token", p.getPurchaseToken()); o.put("orderId", p.getOrderId() == null ? "" : p.getOrderId()); o.put("sku", p.getProducts().isEmpty() ? "" : p.getProducts().get(0)); c.resolve(o); } else c.reject(err);
        try { bridge.releaseCall(c); } catch (Exception ignored) { }
    }

    @Override public void onPurchasesUpdated(BillingResult r, List<Purchase> purchases) {
        int code = r.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase p : purchases) {
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) { finishBuy(p, null); return; }
                if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) { finishBuy(null, "pending"); return; }
            }
            finishBuy(null, "failed");
        } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) finishBuy(null, "cancelled");
        else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) finishBuy(null, "owned");
        else finishBuy(null, "failed");
    }

    @PluginMethod
    public void queryOwned(final PluginCall call) {
        ready(() -> {
            try {
                client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(), (br, list) -> {
                    JSArray out = new JSArray();
                    if (br.getResponseCode() == BillingClient.BillingResponseCode.OK && list != null) {
                        for (Purchase p : list) { if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED || p.getProducts().isEmpty()) continue; JSObject o = new JSObject(); o.put("sku", p.getProducts().get(0)); o.put("token", p.getPurchaseToken()); o.put("orderId", p.getOrderId() == null ? "" : p.getOrderId()); out.put(o); }
                    }
                    JSObject res = new JSObject(); res.put("purchases", out); call.resolve(res);
                });
            } catch (Exception e) { call.reject("failed"); }
        }, call);
    }
}
