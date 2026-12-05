package io.github.s1rne.struna;

import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.yandex.mobile.ads.common.AdError;
import com.yandex.mobile.ads.common.AdRequest;
import com.yandex.mobile.ads.common.AdRequestError;
import com.yandex.mobile.ads.common.ImpressionData;
import com.yandex.mobile.ads.common.YandexAds;
import com.yandex.mobile.ads.rewarded.Reward;
import com.yandex.mobile.ads.rewarded.RewardedAd;
import com.yandex.mobile.ads.rewarded.RewardedAdEventListener;
import com.yandex.mobile.ads.rewarded.RewardedAdLoadListener;
import com.yandex.mobile.ads.rewarded.RewardedAdLoader;

// Ролик с наградой от Яндекса. Показывается только по нажатию пользователя: открыть особые
// звуки или сохранить ролик без подписи. Все вызовы SDK идут в главном потоке.
@CapacitorPlugin(name = "Ads")
public class AdsPlugin extends Plugin {

    private static final String AD_UNIT = BuildConfig.DEBUG ? "demo-rewarded-yandex" : "R-M-20596971-1";
    private static final long RETRY_MS = 30_000;
    // Сколько ждать ролик после нажатия, если он еще не загружен.
    private static final long WAIT_MS = 8_000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private RewardedAdLoader loader;
    private RewardedAd ad;
    private boolean loading;
    private boolean retried;
    private PluginCall waiting;
    private final Runnable retry = this::request;
    private final Runnable giveUp = () -> {
        if (waiting != null) {
            waiting.reject("Ролик недоступен", "UNAVAILABLE");
            waiting = null;
        }
    };

    @Override
    public void load() {
        main.post(() -> {
            YandexAds.initialize(getContext(), () -> {});
            loader = new RewardedAdLoader(getContext());
        });
    }

    @PluginMethod
    public void preload(PluginCall call) {
        main.post(() -> {
            retried = false;
            request();
        });
        call.resolve();
    }

    @PluginMethod
    public void showRewarded(PluginCall call) {
        main.post(() -> {
            if (ad != null) {
                show(call);
                return;
            }
            if (waiting != null) waiting.reject("Ролик недоступен", "UNAVAILABLE");
            waiting = call;
            main.removeCallbacks(giveUp);
            main.postDelayed(giveUp, WAIT_MS);
            retried = false;
            request();
        });
    }

    private void request() {
        if (loader == null || ad != null || loading) return;
        main.removeCallbacks(retry);
        loading = true;
        loader.loadAd(new AdRequest.Builder(AD_UNIT).build(), new RewardedAdLoadListener() {
            @Override
            public void onAdLoaded(RewardedAd loaded) {
                loading = false;
                retried = false;
                ad = loaded;
                if (waiting != null) {
                    main.removeCallbacks(giveUp);
                    PluginCall call = waiting;
                    waiting = null;
                    show(call);
                }
            }

            @Override
            public void onAdFailedToLoad(AdRequestError error) {
                loading = false;
                main.removeCallbacks(giveUp);
                giveUp.run();
                // Одна повторная попытка через 30 с, дальше только по новому нажатию.
                if (!retried) {
                    retried = true;
                    main.postDelayed(retry, RETRY_MS);
                }
            }
        });
    }

    private void show(PluginCall call) {
        RewardedAd current = ad;
        ad = null;
        boolean[] rewarded = { false };
        current.setAdEventListener(new RewardedAdEventListener() {
            @Override
            public void onAdShown() {}

            @Override
            public void onAdFailedToShow(AdError error) {
                current.setAdEventListener(null);
                call.reject("Ролик недоступен", "UNAVAILABLE");
                request();
            }

            @Override
            public void onAdDismissed() {
                current.setAdEventListener(null);
                JSObject ret = new JSObject();
                ret.put("rewarded", rewarded[0]);
                call.resolve(ret);
                request();
            }

            @Override
            public void onAdClicked() {}

            @Override
            public void onAdImpression(ImpressionData data) {}

            @Override
            public void onRewarded(Reward reward) {
                rewarded[0] = true;
            }
        });
        current.show(getActivity());
    }
}
