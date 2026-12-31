package com.app.nisisiafrica;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.biometric.BiometricManager.Authenticators;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;

import org.json.JSONObject;

import java.util.Objects;

/** Consent once, unlock every launch, then open the mini app and hand it the user's identity. */
public class MiniAppActivity extends AppCompatActivity {

    static final String EXTRA_ID = "mini_app_id";

    private MiniApps.App app;
    private FirebaseUser user;
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        app = MiniApps.find(getIntent().getStringExtra(EXTRA_ID));
        user = FirebaseAuth.getInstance().getCurrentUser();
        if (app == null || user == null || !app.url.startsWith("https://")) {
            finish();
            return;
        }
        setTitle(app.name);

        SharedPreferences consent = getSharedPreferences("mini_app_consent", Context.MODE_PRIVATE);
        String key = user.getUid() + ":" + app.id;
        if (consent.getBoolean(key, false)) {
            unlock();
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Open " + app.name + "?")
                .setMessage(app.name + " will receive your name, email and account ID.")
                .setPositiveButton("Allow", (d, w) -> {
                    consent.edit().putBoolean(key, true).apply();
                    unlock();
                })
                .setNegativeButton("Cancel", (d, w) -> finish())
                .setOnCancelListener(d -> finish())
                .show();
    }

    private void unlock() {
        BiometricPrompt prompt = new BiometricPrompt(this, ContextCompat.getMainExecutor(this),
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult r) {
                        open();
                    }

                    @Override
                    public void onAuthenticationError(int code, @NonNull CharSequence msg) {
                        Toast.makeText(MiniAppActivity.this, msg, Toast.LENGTH_SHORT).show();
                        finish();
                    }
                });
        prompt.authenticate(new BiometricPrompt.PromptInfo.Builder()
                .setTitle("Unlock " + app.name)
                .setAllowedAuthenticators(Authenticators.BIOMETRIC_WEAK | Authenticators.DEVICE_CREDENTIAL)
                .build());
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void open() {
        web = new WebView(this);
        setContentView(web);
        ViewCompat.setOnApplyWindowInsetsListener(web, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.ime());
            ((android.view.ViewGroup.MarginLayoutParams) v.getLayoutParams())
                    .setMargins(bars.left, bars.top, bars.right, bars.bottom);
            v.requestLayout();
            return insets;
        });
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (sameOrigin(uri)) return false;
                // Anything off-origin leaves the mini app.
                if ("https".equals(uri.getScheme())) {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (sameOrigin(Uri.parse(url))) sendAuth();
            }
        });
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (web.canGoBack()) web.goBack();
                else finish();
            }
        });
        web.loadUrl(app.url);
    }

    private boolean sameOrigin(Uri uri) {
        Uri home = Uri.parse(app.url);
        return "https".equals(uri.getScheme())
                && Objects.equals(home.getEncodedAuthority(), uri.getEncodedAuthority());
    }

    private void sendAuth() {
        if (!app.firstParty) {
            dispatch(null);
            return;
        }
        user.getIdToken(false).addOnSuccessListener(this, r -> dispatch(r.getToken()));
    }

    private void dispatch(String token) {
        if (web.getUrl() == null || !sameOrigin(Uri.parse(web.getUrl()))) return;
        try {
            JSONObject auth = new JSONObject()
                    .put("uid", user.getUid())
                    .put("name", user.getDisplayName())
                    .put("email", user.getEmail())
                    .putOpt("idToken", token);
            web.evaluateJavascript("window.nsAuth=" + auth
                    + ";window.dispatchEvent(new CustomEvent('ns-auth',{detail:window.nsAuth}));", null);
        } catch (org.json.JSONException ignored) {
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
