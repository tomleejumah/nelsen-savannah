package com.app.nisisiafrica;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceResponse;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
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
    private ProgressBar progress;
    private View errorView;
    private boolean failed;
    private ValueCallback<Uri[]> fileCallback;

    private final ActivityResultLauncher<Intent> filePicker = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(), result -> {
                if (fileCallback == null) return;
                Intent data = result.getData();
                Uri[] uris = WebChromeClient.FileChooserParams.parseResult(result.getResultCode(), data);
                if (result.getResultCode() == RESULT_OK && data != null && data.getClipData() != null) {
                    uris = new Uri[data.getClipData().getItemCount()];
                    for (int i = 0; i < uris.length; i++) uris[i] = data.getClipData().getItemAt(i).getUri();
                }
                fileCallback.onReceiveValue(uris);
                fileCallback = null;
            });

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
        FrameLayout root = new FrameLayout(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        root.addView(progress, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));
        errorView = buildErrorView();
        root.addView(errorView, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.ime());
            ((android.view.ViewGroup.MarginLayoutParams) v.getLayoutParams())
                    .setMargins(bars.left, bars.top, bars.right, bars.bottom);
            v.requestLayout();
            return insets;
        });
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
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
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                failed = false;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showError();
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 500) showError();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (failed) return;
                errorView.setVisibility(View.GONE);
                if (sameOrigin(Uri.parse(url))) sendAuth();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int value) {
                progress.setProgress(value);
                progress.setVisibility(value < 100 ? View.VISIBLE : View.GONE);
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = params.createIntent();
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    filePicker.launch(intent);
                } catch (android.content.ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
                return true;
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

    private View buildErrorView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(ContextCompat.getColor(this, R.color.surface));
        box.setClickable(true);
        TextView text = new TextView(this);
        text.setText("Couldn't load " + app.name + ". Check your connection.");
        text.setTextColor(ContextCompat.getColor(this, R.color.ns_ink));
        text.setGravity(Gravity.CENTER);
        text.setPadding(48, 0, 48, 24);
        Button retry = new Button(this);
        retry.setText("Retry");
        retry.setOnClickListener(v -> web.reload());
        box.addView(text);
        box.addView(retry, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        box.setVisibility(View.GONE);
        return box;
    }

    private void showError() {
        failed = true;
        errorView.setVisibility(View.VISIBLE);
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
