package com.app.nisisiafrica.Utils;

import android.app.Activity;
import android.content.Intent;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;

import com.app.nisisiafrica.AssistantActivity;
import com.app.nisisiafrica.Auth.LoginSignUpActivity;
import com.app.nisisiafrica.IntroActivity;
import com.app.nisisiafrica.LockScreenActivity;
import com.app.nisisiafrica.MainActivity;
import com.app.nisisiafrica.R;
import com.app.nisisiafrica.SetpinActivity;
import com.app.nisisiafrica.data.remote.AssistantApi;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;

public final class AssistantOverlay {
    private static final int TAG = 0x4E534149;

    private AssistantOverlay() {}

    public static void attach(Activity activity) {
        if (activity == null || skip(activity)) return;
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null) return;
        ViewGroup root = activity.findViewById(android.R.id.content);
        if (root == null || root.findViewById(TAG) != null) return;

        ImageView button = new ImageView(activity);
        button.setId(TAG);
        button.setImageResource(R.drawable.nelsen_icon);
        button.setBackgroundColor(0xFF7C1F32);
        button.setPadding(28, 28, 28, 28);
        button.setContentDescription(activity.getString(R.string.chat_ai_assistant));
        button.setVisibility(View.GONE);
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(140, 140);
        params.gravity = Gravity.BOTTOM | Gravity.END;
        params.setMargins(0, 0, 36, 48);
        root.addView(button, params);
        button.setOnClickListener(v -> open(activity));

        user.getIdToken(false).addOnSuccessListener(result -> new Thread(() -> {
            boolean enabled = false;
            try {
                enabled = AssistantApi.INSTANCE.config(result.getToken());
            } catch (Exception ignored) {
            }
            boolean show = enabled;
            activity.runOnUiThread(() -> button.setVisibility(show ? View.VISIBLE : View.GONE));
        }).start());
    }

    public static void open(Activity activity) {
        Intent intent = new Intent(activity, AssistantActivity.class);
        intent.putExtra(AssistantActivity.EXTRA_SCREEN, activity.getClass().getSimpleName());
        activity.startActivity(intent);
    }

    private static boolean skip(Activity activity) {
        return activity instanceof AssistantActivity
                || activity instanceof MainActivity
                || activity instanceof LoginSignUpActivity
                || activity instanceof IntroActivity
                || activity instanceof LockScreenActivity
                || activity instanceof SetpinActivity;
    }
}
