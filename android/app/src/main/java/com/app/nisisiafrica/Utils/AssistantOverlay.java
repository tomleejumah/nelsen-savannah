package com.app.nisisiafrica.Utils;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;

import com.app.nisisiafrica.AssistantActivity;
import com.app.nisisiafrica.Auth.LoginSignUpActivity;
import com.app.nisisiafrica.MainActivity;
import com.app.nisisiafrica.IntroActivity;
import com.app.nisisiafrica.LockScreenActivity;
import com.app.nisisiafrica.MediaViewerActivity;
import com.app.nisisiafrica.R;
import com.app.nisisiafrica.SetpinActivity;
import com.app.nisisiafrica.data.remote.AssistantApi;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;

public final class AssistantOverlay {
    private static final int TAG = 0x4E534149;
    private static final int SUPPRESS_TAG = 0x4E534153;
    private static final int ENABLED_TAG = 0x4E534145;
    private static final String PREFS = "nelsen_assistant_fab";

    private AssistantOverlay() {}

    public static void attach(Activity activity) {
        if (activity == null || skip(activity)) return;
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null) return;
        ViewGroup root = activity.findViewById(android.R.id.content);
        if (root == null) return;
        ImageView button = root.findViewById(TAG);
        if (button == null) {
            button = createButton(activity, root);
        }
        applySavedPosition(activity, button);
        applyVisibility(activity, button);

        ImageView target = button;
        user.getIdToken(false).addOnSuccessListener(result -> new Thread(() -> {
            boolean enabled = false;
            try {
                enabled = AssistantApi.INSTANCE.config(result.getToken());
            } catch (Exception ignored) {
            }
            boolean show = enabled;
            activity.runOnUiThread(() -> {
                target.setTag(ENABLED_TAG, show);
                applyVisibility(activity, target);
            });
        }).start());
    }

    public static void setSuppressed(Activity activity, boolean suppressed) {
        if (activity == null) return;
        View content = activity.findViewById(android.R.id.content);
        if (content != null) content.setTag(SUPPRESS_TAG, suppressed);
        View button = content != null ? content.findViewById(TAG) : null;
        if (button != null) applyVisibility(activity, button);
    }

    public static void open(Activity activity) {
        if (activity instanceof MainActivity) {
            ((MainActivity) activity).openAssistantChat();
            return;
        }
        Intent intent = new Intent(activity, MainActivity.class);
        intent.putExtra(MainActivity.EXTRA_OPEN_CHAT_ID, "nelsen_assistant");
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        activity.startActivity(intent);
    }

    private static ImageView createButton(Activity activity, ViewGroup root) {
        ImageView button = new ImageView(activity);
        button.setId(TAG);
        button.setImageResource(R.drawable.ic_ai_assistant);
        button.setBackgroundResource(R.drawable.bg_assistant_fab);
        button.setPadding(dp(activity, 14), dp(activity, 14), dp(activity, 14), dp(activity, 14));
        button.setContentDescription(activity.getString(R.string.chat_ai_assistant));
        button.setElevation(dp(activity, 8));
        button.setVisibility(View.GONE);
        button.setTag(ENABLED_TAG, false);
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(dp(activity, 56), dp(activity, 56));
        root.addView(button, params);
        button.setOnClickListener(v -> open(activity));
        enableDrag(activity, root, button);
        return button;
    }

    private static void enableDrag(Activity activity, ViewGroup root, View button) {
        final int slop = ViewConfiguration.get(activity).getScaledTouchSlop();
        button.setOnTouchListener(new View.OnTouchListener() {
            float downRawX;
            float downRawY;
            float startX;
            float startY;
            boolean dragging;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        downRawX = event.getRawX();
                        downRawY = event.getRawY();
                        startX = v.getX();
                        startY = v.getY();
                        dragging = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = event.getRawX() - downRawX;
                        float dy = event.getRawY() - downRawY;
                        if (!dragging && Math.hypot(dx, dy) > slop) dragging = true;
                        if (dragging) {
                            moveWithin(root, v, startX + dx, startY + dy);
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        if (dragging) {
                            savePosition(activity, v);
                        } else if (event.getActionMasked() == MotionEvent.ACTION_UP) {
                            v.performClick();
                        }
                        return true;
                    default:
                        return false;
                }
            }
        });
    }

    private static void applySavedPosition(Activity activity, View button) {
        ViewGroup root = (ViewGroup) button.getParent();
        if (root == null) return;
        button.post(() -> {
            SharedPreferences prefs = activity.getSharedPreferences(PREFS, Activity.MODE_PRIVATE);
            float savedX = prefs.getFloat("x", -1f);
            float savedY = prefs.getFloat("y", -1f);
            if (savedX >= 0f && savedY >= 0f && root.getWidth() > 0 && root.getHeight() > 0) {
                moveWithin(root, button, savedX * root.getWidth(), savedY * root.getHeight());
            } else {
                float x = root.getWidth() - button.getWidth() - dp(activity, 16);
                float y = root.getHeight() - button.getHeight() - dp(activity, 112);
                moveWithin(root, button, x, y);
            }
        });
    }

    private static void savePosition(Activity activity, View button) {
        ViewGroup root = (ViewGroup) button.getParent();
        if (root == null || root.getWidth() == 0 || root.getHeight() == 0) return;
        activity.getSharedPreferences(PREFS, Activity.MODE_PRIVATE)
                .edit()
                .putFloat("x", button.getX() / root.getWidth())
                .putFloat("y", button.getY() / root.getHeight())
                .apply();
    }

    private static void moveWithin(ViewGroup root, View button, float x, float y) {
        float maxX = Math.max(0, root.getWidth() - button.getWidth());
        float maxY = Math.max(0, root.getHeight() - button.getHeight());
        button.setX(Math.max(0, Math.min(x, maxX)));
        button.setY(Math.max(0, Math.min(y, maxY)));
    }

    private static void applyVisibility(Activity activity, View button) {
        View content = activity.findViewById(android.R.id.content);
        boolean suppressed = content != null && Boolean.TRUE.equals(content.getTag(SUPPRESS_TAG));
        boolean enabled = Boolean.TRUE.equals(button.getTag(ENABLED_TAG));
        button.setVisibility(!suppressed && enabled ? View.VISIBLE : View.GONE);
    }

    private static boolean skip(Activity activity) {
        return activity instanceof AssistantActivity
                || activity instanceof MediaViewerActivity
                || activity instanceof LoginSignUpActivity
                || activity instanceof IntroActivity
                || activity instanceof LockScreenActivity
                || activity instanceof SetpinActivity;
    }

    private static int dp(Activity activity, int value) {
        return Math.round(value * activity.getResources().getDisplayMetrics().density);
    }
}
