package com.app.nisisiafrica;

import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

import com.app.nisisiafrica.data.remote.AssistantApi;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;

import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class AssistantActivity extends AppCompatActivity {
    public static final String EXTRA_SCREEN = "screen";
    public static final String EXTRA_TRACK_ID = "trackId";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private LinearLayout messages;
    private ScrollView scroll;
    private EditText input;
    private TextView status;
    private Button send;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_assistant);
        messages = findViewById(R.id.assistantMessages);
        scroll = findViewById(R.id.assistantScroll);
        input = findViewById(R.id.assistantInput);
        status = findViewById(R.id.assistantStatus);
        send = findViewById(R.id.assistantSend);
        findViewById(R.id.assistantClose).setOnClickListener(v -> finish());
        send.setOnClickListener(v -> sendMessage());
        loadHistory();
    }

    private void loadHistory() {
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null) {
            finish();
            return;
        }
        status.setText("Loading…");
        user.getIdToken(false).addOnSuccessListener(result -> executor.execute(() -> {
            try {
                List<AssistantApi.Message> history = AssistantApi.INSTANCE.history(result.getToken());
                runOnUiThread(() -> {
                    messages.removeAllViews();
                    if (history.isEmpty()) {
                        addBubble("Ask about a course, a lesson, or your school workspace.", false);
                    }
                    for (AssistantApi.Message message : history) {
                        addBubble(message.getText(), "user".equals(message.getRole()));
                    }
                    status.setText("");
                    scroll.post(() -> scroll.fullScroll(ScrollView.FOCUS_DOWN));
                });
            } catch (Exception error) {
                runOnUiThread(() -> status.setText("Could not load the assistant."));
            }
        }));
    }

    private void sendMessage() {
        String text = input.getText().toString().trim();
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (text.isEmpty() || user == null) return;
        input.setText("");
        addBubble(text, true);
        send.setEnabled(false);
        status.setText("Thinking…");
        String screen = getIntent().getStringExtra(EXTRA_SCREEN);
        String trackId = getIntent().getStringExtra(EXTRA_TRACK_ID);
        user.getIdToken(false).addOnSuccessListener(result -> executor.execute(() -> {
            try {
                String reply = AssistantApi.INSTANCE.chat(
                        result.getToken(),
                        text,
                        screen == null ? "android" : screen,
                        trackId
                );
                runOnUiThread(() -> {
                    addBubble(reply, false);
                    status.setText("");
                    send.setEnabled(true);
                    scroll.post(() -> scroll.fullScroll(ScrollView.FOCUS_DOWN));
                });
            } catch (Exception error) {
                runOnUiThread(() -> {
                    status.setText(error.getMessage());
                    send.setEnabled(true);
                    Toast.makeText(this, error.getMessage(), Toast.LENGTH_LONG).show();
                });
            }
        })).addOnFailureListener(error -> {
            status.setText("Sign in again to use the assistant.");
            send.setEnabled(true);
        });
    }

    private void addBubble(String text, boolean mine) {
        TextView bubble = new TextView(this);
        bubble.setText(text);
        bubble.setTextSize(15f);
        bubble.setPadding(28, 18, 28, 18);
        bubble.setTextColor(mine ? 0xFFFFFFFF : 0xFF1A1A1A);
        bubble.setBackgroundColor(mine ? 0xFF7C1F32 : 0xFFF4F4F5);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        params.gravity = mine ? Gravity.END : Gravity.START;
        params.topMargin = 12;
        bubble.setLayoutParams(params);
        messages.addView(bubble);
    }

    @Override
    protected void onDestroy() {
        executor.shutdownNow();
        super.onDestroy();
    }
}
