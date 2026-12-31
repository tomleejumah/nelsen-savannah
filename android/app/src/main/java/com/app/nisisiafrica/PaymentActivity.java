package com.app.nisisiafrica;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.activity.EdgeToEdge;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.app.nisisiafrica.data.Model.LmsModels;
import com.app.nisisiafrica.data.remote.ApiClient;
import com.google.android.material.button.MaterialButton;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.gson.Gson;

import java.util.Locale;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/** Hosted course checkout. Access is granted only after server-side verification. */
public class PaymentActivity extends AppCompatActivity {
    public static final String EXTRA_TRACK_ID = "payment_track_id";
    public static final String EXTRA_TITLE = "payment_title";
    public static final String EXTRA_AMOUNT = "payment_amount";
    public static final String EXTRA_CURRENCY = "payment_currency";
    public static final String EXTRA_PURCHASE_ID = "payment_purchase_id";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private String uid, trackId, title, currency, purchaseId, checkoutUrl;
    private int amount;
    private TextView heading, details, status;
    private ProgressBar progress;
    private MaterialButton primary, secondary, close;
    private EditText email;
    private boolean busy, resumed, paid;
    private int polls;
    private String receiptEmail;

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null) {
            startActivity(new Intent(this, com.app.nisisiafrica.Auth.LoginSignUpActivity.class));
            finish();
            return;
        }
        uid = user.getUid();
        prefs = getSharedPreferences("course_payments", MODE_PRIVATE);
        buildUi();
        readIntent(getIntent());
        if (savedInstanceState != null) {
            String saved = savedInstanceState.getString("purchaseId");
            if (!TextUtils.isEmpty(saved)) purchaseId = saved;
            checkoutUrl = savedInstanceState.getString("checkoutUrl", checkoutUrl);
        }
        if (TextUtils.isEmpty(purchaseId) && TextUtils.isEmpty(trackId)) {
            finish();
            return;
        }
        renderInitial();
    }

    private void readIntent(Intent intent) {
        trackId = intent.getStringExtra(EXTRA_TRACK_ID);
        title = intent.getStringExtra(EXTRA_TITLE);
        amount = intent.getIntExtra(EXTRA_AMOUNT, 0);
        currency = intent.getStringExtra(EXTRA_CURRENCY);
        purchaseId = intent.getStringExtra(EXTRA_PURCHASE_ID);
        Uri data = intent.getData();
        if (data != null && "nelsensavannah".equals(data.getScheme())
                && "payment-result".equals(data.getHost())) {
            String returned = data.getQueryParameter("payment");
            if (returned != null && returned.matches("pur_[a-f0-9]{24}")) {
                purchaseId = returned;
            }
        }
        if (TextUtils.isEmpty(purchaseId) && !TextUtils.isEmpty(trackId)) {
            purchaseId = prefs.getString(key(), null);
        }
        if (!TextUtils.isEmpty(purchaseId)) {
            checkoutUrl = prefs.getString(uid + ":url:" + purchaseId, null);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (prefs == null) return;
        readIntent(intent);
        polls = 0;
        if (!TextUtils.isEmpty(purchaseId)) verify();
    }

    private String key() {
        return uid + ":track:" + trackId;
    }

    private void savePurchase(LmsModels.CheckoutData data) {
        purchaseId = data.purchaseId;
        if (!TextUtils.isEmpty(data.trackId)) trackId = data.trackId;
        checkoutUrl = data.checkoutUrl;
        SharedPreferences.Editor edit = prefs.edit();
        if (!TextUtils.isEmpty(trackId)) edit.putString(key(), purchaseId);
        if (!TextUtils.isEmpty(checkoutUrl)) edit.putString(uid + ":url:" + purchaseId, checkoutUrl);
        edit.apply();
    }

    private void clearPurchase() {
        SharedPreferences.Editor edit = prefs.edit();
        if (!TextUtils.isEmpty(trackId)) edit.remove(key());
        if (!TextUtils.isEmpty(purchaseId)) edit.remove(uid + ":url:" + purchaseId);
        edit.apply();
    }

    private void buildUi() {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(Color.WHITE);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_VERTICAL);
        scroll.addView(root);
        ViewCompat.setOnApplyWindowInsetsListener(scroll, (v, insets) -> {
            androidx.core.graphics.Insets bars = insets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.ime());
            root.setPadding(dp(24) + bars.left, dp(24) + bars.top,
                    dp(24) + bars.right, dp(24) + bars.bottom);
            return insets;
        });

        TextView eyebrow = text(13, false);
        eyebrow.setText("Course checkout");
        eyebrow.setTextColor(Color.rgb(128, 0, 24));
        root.addView(eyebrow);

        heading = text(28, true);
        add(root, heading, 8);
        details = text(16, false);
        details.setPadding(dp(18), dp(18), dp(18), dp(18));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.rgb(247, 247, 247));
        bg.setCornerRadius(dp(20));
        details.setBackground(bg);
        add(root, details, 24);

        status = text(15, false);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        add(root, status, 20);

        email = new EditText(this);
        email.setHint("Email for your receipt");
        email.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        email.setTextColor(Color.rgb(23, 23, 23));
        email.setVisibility(View.GONE);
        add(root, email, 12);

        progress = new ProgressBar(this);
        progress.setVisibility(View.GONE);
        LinearLayout.LayoutParams pp = new LinearLayout.LayoutParams(dp(32), dp(32));
        pp.gravity = Gravity.CENTER_HORIZONTAL;
        pp.topMargin = dp(16);
        root.addView(progress, pp);

        primary = new MaterialButton(this);
        primary.setTextColor(Color.WHITE);
        primary.setBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.rgb(145, 0, 24)));
        primary.setCornerRadius(dp(28));
        primary.setAllCaps(false);
        add(root, primary, 28);

        secondary = new MaterialButton(this, null, com.google.android.material.R.attr.materialButtonOutlinedStyle);
        secondary.setTextColor(Color.rgb(23, 23, 23));
        secondary.setCornerRadius(dp(28));
        secondary.setAllCaps(false);
        add(root, secondary, 10);

        close = new MaterialButton(this, null, com.google.android.material.R.attr.borderlessButtonStyle);
        close.setText("Close");
        close.setTextColor(Color.rgb(60, 60, 60));
        close.setAllCaps(false);
        close.setOnClickListener(v -> finish());
        add(root, close, 6);
        setContentView(scroll);
    }

    private void renderInitial() {
        heading.setText("Unlock this course");
        String price = amount > 0
                ? String.format(Locale.US, "%s %.2f", currency == null ? "" : currency, amount / 100.0)
                : "";
        details.setText((TextUtils.isEmpty(title) ? "Course" : title)
                + (price.isEmpty() ? "" : "\n\n" + price + " · One-time payment"));
        if (!TextUtils.isEmpty(purchaseId)) {
            status.setText("Checking your payment…");
            primary.setVisibility(View.GONE);
            secondary.setVisibility(View.GONE);
        } else {
            status.setText("Review your order and continue to payment. Your course will unlock after the payment is confirmed.");
            button(primary, "Continue to payment", v -> checkout());
            secondary.setVisibility(View.GONE);
        }
    }

    private interface TokenAction { void run(String bearer); }

    private void withToken(TokenAction action) {
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null || !uid.equals(user.getUid())) {
            setBusy(false);
            status.setText("Your account has changed. Close this screen and sign in again.");
            primary.setVisibility(View.GONE);
            secondary.setVisibility(View.GONE);
            return;
        }
        user.getIdToken(false).addOnCompleteListener(task -> {
            if (isFinishing() || isDestroyed()) return;
            if (!task.isSuccessful() || task.getResult() == null) {
                showError("Could not authenticate. Please try again.");
                return;
            }
            action.run("Bearer " + task.getResult().getToken());
        });
    }

    private void checkout() {
        if (busy || TextUtils.isEmpty(trackId)) return;
        if (email.getVisibility() == View.VISIBLE) {
            receiptEmail = email.getText().toString().trim();
            if (!android.util.Patterns.EMAIL_ADDRESS.matcher(receiptEmail).matches()) {
                email.setError("Enter a valid email address");
                return;
            }
        }
        setBusy(true);
        status.setText("Processing your payment…");
        LmsModels.CheckoutBody body = new LmsModels.CheckoutBody(trackId);
        if (amount > 0) {
            body.expectedAmountMinor = amount;
            body.expectedCurrency = currency;
        }
        body.email = receiptEmail;
        withToken(bearer -> ApiClient.getLmsService().checkout(bearer, body)
                .enqueue(new Callback<LmsModels.CheckoutEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.CheckoutEnvelope> call,
                                           Response<LmsModels.CheckoutEnvelope> response) {
                        if (isFinishing() || isDestroyed()) return;
                        setBusy(false);
                        LmsModels.CheckoutEnvelope result = response.body();
                        if (!response.isSuccessful() || result == null || !result.ok || result.data == null) {
                            LmsModels.CheckoutEnvelope error = parseError(response);
                            if (error != null && error.data != null && "EMAIL_REQUIRED".equals(error.data.code)) {
                                email.setVisibility(View.VISIBLE);
                            }
                            showError(error != null && error.error != null ? error.error : "Could not start checkout.");
                            return;
                        }
                        LmsModels.CheckoutData data = result.data;
                        email.setVisibility(View.GONE);
                        if ("paid".equals(data.status)) {
                            if (!TextUtils.isEmpty(data.purchaseId)) savePurchase(data);
                            renderPaid(data);
                        } else if ("pending".equals(data.status) && !TextUtils.isEmpty(data.checkoutUrl)) {
                            savePurchase(data);
                            polls = 0;
                            renderPending(data);
                            openCheckout();
                        } else {
                            if (!TextUtils.isEmpty(data.purchaseId)) savePurchase(data);
                            showError("Your payment has not been confirmed. Check its status before trying again.");
                        }
                    }

                    @Override
                    public void onFailure(Call<LmsModels.CheckoutEnvelope> call, Throwable t) {
                        if (isFinishing() || isDestroyed()) return;
                        showError("Connection problem. Check your internet connection and try again.");
                    }
                }));
    }

    private void openCheckout() {
        if (TextUtils.isEmpty(checkoutUrl)) {
            verify();
            return;
        }
        Uri uri = Uri.parse(checkoutUrl);
        if (!"https".equalsIgnoreCase(uri.getScheme())) {
            showError("The payment provider returned an invalid checkout link.");
            return;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException e) {
            showError("No browser is available to open the payment page.");
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        polls = 0;
        if (prefs != null && !TextUtils.isEmpty(purchaseId) && !paid) verify();
    }

    @Override
    protected void onPause() {
        resumed = false;
        handler.removeCallbacksAndMessages(null);
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString("purchaseId", purchaseId);
        out.putString("checkoutUrl", checkoutUrl);
    }

    private void verify() {
        if (busy || TextUtils.isEmpty(purchaseId)) return;
        handler.removeCallbacksAndMessages(null);
        setBusy(true);
        final String requested = purchaseId;
        withToken(bearer -> ApiClient.getLmsService().verifyPayment(bearer, requested)
                .enqueue(new Callback<LmsModels.CheckoutEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.CheckoutEnvelope> call,
                                           Response<LmsModels.CheckoutEnvelope> response) {
                        if (isFinishing() || isDestroyed()) return;
                        setBusy(false);
                        LmsModels.CheckoutEnvelope result = response.body();
                        if (!response.isSuccessful() || result == null || !result.ok || result.data == null) {
                            if (response.code() == 404) {
                                clearPurchase();
                                purchaseId = null;
                                checkoutUrl = null;
                                if (!TextUtils.isEmpty(trackId)) renderInitial();
                                else showError("Payment not found for this account.");
                                return;
                            }
                            LmsModels.CheckoutEnvelope error = parseError(response);
                            showError(error != null && error.error != null
                                    ? error.error : "Could not check your payment.");
                            return;
                        }
                        LmsModels.CheckoutData data = result.data;
                        if (!TextUtils.isEmpty(data.trackId)) trackId = data.trackId;
                        updateDetails(data);
                        String state = data.status == null ? "" : data.status;
                        if ("paid".equals(state) || "partially_refunded".equals(state)) {
                            renderPaid(data);
                        } else if ("pending".equals(state) || "initializing".equals(state)
                                || "initialization_unknown".equals(state)) {
                            if (!TextUtils.isEmpty(data.checkoutUrl)) checkoutUrl = data.checkoutUrl;
                            renderPending(data);
                            if (resumed && polls < 6) {
                                polls++;
                                handler.postDelayed(() -> verify(), 4000);
                            }
                        } else {
                            clearPurchase();
                            heading.setText(label(state));
                            status.setText(!TextUtils.isEmpty(data.message) ? data.message
                                    : "refunded".equals(state) ? "Your refund has been processed."
                                    : "refund_pending".equals(state) ? "Your refund is being processed."
                                    : "We haven't received a successful payment.");
                            secondary.setVisibility(View.GONE);
                            if (("failed".equals(state) || "expired".equals(state)
                                    || "initialization_failed".equals(state)) && !TextUtils.isEmpty(trackId)) {
                                button(primary, "Try payment again", v -> {
                                    purchaseId = null;
                                    checkoutUrl = null;
                                    checkout();
                                });
                            } else {
                                primary.setVisibility(View.GONE);
                            }
                        }
                    }

                    @Override
                    public void onFailure(Call<LmsModels.CheckoutEnvelope> call, Throwable t) {
                        if (isFinishing() || isDestroyed()) return;
                        showError("Could not check your payment. Your payment status will be checked again when you reconnect.");
                    }
                }));
    }

    private void updateDetails(LmsModels.CheckoutData data) {
        StringBuilder sb = new StringBuilder();
        sb.append(!TextUtils.isEmpty(data.courseTitle) ? data.courseTitle
                : !TextUtils.isEmpty(title) ? title : "Course");
        if (data.amountMinor != null) {
            sb.append("\n\n").append(String.format(Locale.US, "%s %.2f",
                    data.currency == null ? "" : data.currency, data.amountMinor / 100.0));
        }
        if (!TextUtils.isEmpty(data.reference)) sb.append("\n\nReference\n").append(data.reference);
        details.setText(sb.toString());
    }

    private void renderPending(LmsModels.CheckoutData data) {
        heading.setText("Waiting for payment");
        status.setText("Complete the payment in your browser, then return here. "
                + "We'll unlock your course as soon as the payment is confirmed.");
        button(primary, "Check payment status", v -> {
            polls = 0;
            verify();
        });
        if (!TextUtils.isEmpty(checkoutUrl)) {
            button(secondary, "Continue to payment", v -> openCheckout());
        } else if (!TextUtils.isEmpty(trackId)) {
            button(secondary, "Restart checkout", v -> checkout());
        } else {
            secondary.setVisibility(View.GONE);
        }
    }

    private void renderPaid(LmsModels.CheckoutData data) {
        paid = true;
        clearPurchase();
        setResult(RESULT_OK);
        heading.setText("Payment confirmed");
        status.setText("Your course access is active. You can start learning now.");
        button(primary, "Open course", v -> {
            // If this screen was opened directly from the browser, open the course.
            if (getIntent().getData() != null || !TextUtils.isEmpty(getIntent().getStringExtra(EXTRA_PURCHASE_ID))) {
                Intent intent = new Intent(this, TrackLearnActivity.class);
                intent.putExtra(TrackLearnActivity.EXTRA_TRACK_ID, trackId);
                if (!TextUtils.isEmpty(data.courseTitle)) {
                    intent.putExtra(TrackLearnActivity.EXTRA_TITLE, data.courseTitle);
                }
                startActivity(intent);
            }
            finish();
        });
        secondary.setVisibility(View.GONE);
    }

    private void showError(String message) {
        setBusy(false);
        status.setText(message);
        if (!TextUtils.isEmpty(purchaseId)) {
            button(primary, "Check payment status", v -> verify());
            if (!TextUtils.isEmpty(checkoutUrl)) {
                button(secondary, "Continue to payment", v -> openCheckout());
            } else if (!TextUtils.isEmpty(trackId)) {
                button(secondary, "Restart checkout", v -> checkout());
            }
        } else if (!TextUtils.isEmpty(trackId)) {
            button(primary, "Try again", v -> checkout());
            secondary.setVisibility(View.GONE);
        }
    }

    private LmsModels.CheckoutEnvelope parseError(Response<?> response) {
        try {
            if (response.errorBody() == null) return null;
            return new Gson().fromJson(response.errorBody().charStream(), LmsModels.CheckoutEnvelope.class);
        } catch (Exception e) {
            return null;
        }
    }

    private void setBusy(boolean value) {
        busy = value;
        progress.setVisibility(value ? View.VISIBLE : View.GONE);
        primary.setEnabled(!value);
        secondary.setEnabled(!value);
    }

    private void button(MaterialButton b, String label, View.OnClickListener listener) {
        b.setVisibility(View.VISIBLE);
        b.setText(label);
        b.setOnClickListener(listener);
    }

    private TextView text(int size, boolean bold) {
        TextView t = new TextView(this);
        t.setTextSize(size);
        t.setTextColor(Color.rgb(23, 23, 23));
        if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return t;
    }

    private void add(LinearLayout root, View view, int top) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(top);
        root.addView(view, lp);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    public static String label(String state) {
        switch (state == null ? "" : state) {
            case "paid": return "Paid";
            case "pending":
            case "initializing":
            case "initialization_unknown": return "Pending";
            case "failed":
            case "initialization_failed": return "Payment failed";
            case "expired": return "Checkout expired";
            case "review": return "Under review";
            case "duplicate": return "Duplicate payment";
            case "refund_pending": return "Refund pending";
            case "refunded": return "Refunded";
            case "partially_refunded": return "Partially refunded";
            default: return state == null ? "" : state;
        }
    }
}
