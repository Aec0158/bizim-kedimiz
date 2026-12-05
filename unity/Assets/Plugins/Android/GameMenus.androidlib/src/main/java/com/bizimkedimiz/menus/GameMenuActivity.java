package com.bizimkedimiz.menus;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import org.json.JSONObject;

/** Screens opened from the Unity scene. The Unity activity remains underneath this panel. */
public final class GameMenuActivity extends Activity {
    private static final String GAME_HOST = "bizim-kedimiz.onrender.com";
    private static final String GAME_URL = "https://" + GAME_HOST + "/";
    private static final String MENU_EXTRA = "game_menu";
    private static final int PICK_FILE = 518;
    private static final int PAPER = Color.rgb(247, 240, 232);
    private static final int INK = Color.rgb(89, 69, 54);

    private WebView web;
    private ProgressBar progress;
    private LinearLayout error;
    private ValueCallback<Uri[]> filePicker;

    public static void open(Activity game, String menu) {
        if (label(menu) == null) return;
        game.runOnUiThread(() -> {
            if (!game.isFinishing() && !game.isDestroyed()) {
                game.startActivity(new Intent(game, GameMenuActivity.class).putExtra(MENU_EXTRA, menu));
            }
        });
    }

    private static String label(String menu) {
        if (menu == null) return null;
        switch (menu) {
            case "games": return "Oyunlar";
            case "notes": return "Notlar";
            case "us": return "Biz";
            case "shop": return "Mağaza";
            case "more": return "Diğer";
            default: return null;
        }
    }

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String title = label(getIntent().getStringExtra(MENU_EXTRA));
        if (title == null) {
            finish();
            return;
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(PAPER);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            });
        }

        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        Button back = new Button(this, null, android.R.attr.borderlessButtonStyle);
        back.setAllCaps(false);
        back.setText("‹ Eve dön");
        back.setTextColor(INK);
        back.setOnClickListener(view -> finish());
        TextView heading = new TextView(this);
        heading.setText(title);
        heading.setTextSize(18);
        heading.setTextColor(INK);
        heading.setGravity(Gravity.CENTER);
        header.addView(back, new LinearLayout.LayoutParams(-2, -1));
        header.addView(heading, new LinearLayout.LayoutParams(0, -1, 1));
        View edge = new View(this);
        header.addView(edge, new LinearLayout.LayoutParams(dp(88), -1));
        root.addView(header, new LinearLayout.LayoutParams(-1, dp(52)));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        root.addView(progress, new LinearLayout.LayoutParams(-1, dp(3)));
        error = new LinearLayout(this);
        error.setOrientation(LinearLayout.VERTICAL);
        error.setGravity(Gravity.CENTER_HORIZONTAL);
        error.setPadding(dp(16), dp(20), dp(16), dp(12));
        TextView errorMessage = new TextView(this);
        errorMessage.setText("Menü yüklenemedi. Bağlantını kontrol et.");
        errorMessage.setTextColor(INK);
        error.addView(errorMessage);
        Button retry = new Button(this);
        retry.setText("Yeniden dene");
        retry.setOnClickListener(view -> loadGame());
        error.addView(retry);
        root.addView(error, new LinearLayout.LayoutParams(-1, -2));

        web = new WebView(this);
        web.setBackgroundColor(PAPER);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMediaPlaybackRequiresUserGesture(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri url = request.getUrl();
                if (isGameOrigin(url)) return false;
                if (request.hasGesture() && ("https".equals(url.getScheme()) || "mailto".equals(url.getScheme()))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, url));
                    } catch (ActivityNotFoundException ignored) {
                        // The Unity menu remains available on devices without a handler.
                    }
                }
                return true;
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (isGameOrigin(Uri.parse(url)) && error.getVisibility() != View.VISIBLE) {
                    view.evaluateJavascript(selectSection(title), null);
                    progress.setVisibility(View.INVISIBLE);
                }
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError failure) {
                if (request.isForMainFrame()) showLoadError();
            }

            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request,
                    android.webkit.WebResourceResponse response) {
                if (request.isForMainFrame()) showLoadError();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int value) {
                progress.setProgress(value);
            }

            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (filePicker != null) filePicker.onReceiveValue(null);
                filePicker = callback;
                try {
                    startActivityForResult(params.createIntent(), PICK_FILE);
                } catch (ActivityNotFoundException unavailable) {
                    filePicker.onReceiveValue(null);
                    filePicker = null;
                }
                return true;
            }
        });

        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
        loadGame();
    }

    private static boolean isGameOrigin(Uri uri) {
        return "https".equals(uri.getScheme()) && GAME_HOST.equalsIgnoreCase(uri.getHost())
            && (uri.getPort() == -1 || uri.getPort() == 443);
    }

    private static String selectSection(String label) {
        return "(() => {" +
            "if (window.top !== window || window.__bizimUnitySection) return;" +
            "window.__bizimUnitySection = true;" +
            "const style = document.createElement('style');" +
            "style.textContent = '.auth-page .google-button,.auth-page .auth-divider{display:none!important}" +
            "html[data-unity-section] nav.mobile-dock{display:none!important}';" +
            "document.head.appendChild(style);" +
            "function openSection() {" +
            " const items = document.querySelectorAll('nav.mobile-dock button');" +
            " const item = Array.from(items).find(button => Array.from(button.childNodes).some(" +
            "   node => node.nodeType === Node.TEXT_NODE && node.textContent.trim() === " + JSONObject.quote(label) + "));" +
            " if (!item) return false;" +
            " item.click();" +
            " document.documentElement.dataset.unitySection = 'true';" +
            " return true;" +
            "}" +
            "if (!openSection()) {" +
            " const observer = new MutationObserver(() => { if (openSection()) observer.disconnect(); });" +
            " observer.observe(document.documentElement, {subtree:true, childList:true});" +
            "}" +
            "})();";
    }

    private void loadGame() {
        error.setVisibility(View.GONE);
        progress.setVisibility(View.VISIBLE);
        web.setVisibility(View.VISIBLE);
        web.loadUrl(GAME_URL);
    }

    private void showLoadError() {
        progress.setVisibility(View.INVISIBLE);
        error.setVisibility(View.VISIBLE);
        web.setVisibility(View.INVISIBLE);
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_FILE && filePicker != null) {
            filePicker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            filePicker = null;
        }
    }

    @Override protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override protected void onDestroy() {
        if (filePicker != null) filePicker.onReceiveValue(null);
        if (web != null) {
            ((LinearLayout) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
