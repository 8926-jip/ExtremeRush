package dev.extremerush.er011.offline;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import java.io.IOException;
import java.util.Locale;

/** Offline WebView test application. Only local assets are served, including iframe navigation. */
public final class TestActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    private WebView web;

    private static String mime(String path) {
        switch (path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) {
            case "html": return "text/html";
            case "js": return "application/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "webp": return "image/webp";
            case "woff2": return "font/woff2";
            case "jpg": return "image/jpeg";
            case "png": return "image/png";
            case "txt": return "text/plain";
            default: return "application/octet-stream";
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        immersive();
        boolean measure = getIntent().getBooleanExtra("measure", false);
        WebView.setWebContentsDebuggingEnabled(measure);
        web = new WebView(this);
        web.setKeepScreenOn(measure);
        web.setBackgroundColor(0xff080b10);
        setContentView(web);
        WebSettings options = web.getSettings();
        options.setJavaScriptEnabled(true);
        options.setDomStorageEnabled(true);
        options.setAllowFileAccess(false);
        options.setAllowContentAccess(false);
        options.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith(ORIGIN);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String path = request.getUrl().getPath();
                if ("GET".equals(request.getMethod()) && request.getUrl().toString().startsWith(ORIGIN)
                        && path != null && !path.contains("..") && !path.startsWith("//")) {
                    if (path.equals("/")) path = "/index.html";
                    try {
                        String type = mime(path);
                        String charset = type.startsWith("text/") || type.equals("application/javascript") ? "UTF-8" : null;
                        return new WebResourceResponse(type, charset, getAssets().open(path.substring(1)));
                    } catch (IOException missing) { /* respond locally below */ }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        String path = "index.html";
        if (measure && "race".equals(getIntent().getStringExtra("scene"))) {
            String id = getIntent().getStringExtra("level");
            if ("sky-ring".equals(id) || "iron-inferno".equals(id) || "coast-rush".equals(id)) {
                String q = getIntent().getStringExtra("quality");
                if (!"low".equals(q) && !"high".equals(q)) q = "medium";
                path = "hybrid/html/game/index.html?level=" + id + "&sound=0&music=0&debug=1&quality=" + q;
            }
        }
        web.loadUrl(ORIGIN + path);
    }

    private void immersive() {
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN |
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }
    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) immersive();
    }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() {
        web.destroy();
        WebView.setWebContentsDebuggingEnabled(false);
        super.onDestroy();
    }
    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
