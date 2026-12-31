package com.app.nisisiafrica;

import android.os.Bundle;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

import com.app.nisisiafrica.data.Model.LmsModels;
import com.app.nisisiafrica.data.remote.ApiClient;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

public class SchoolRegisterActivity extends AppCompatActivity {
    public static final String EXTRA_SCHOOL_ID = "schoolId";
    public static final String EXTRA_CLASS_ID = "classId";
    private static final String[] STATUSES = {"present", "late", "absent", "excused"};

    private String bearer;
    private String schoolId;
    private String classId;
    private boolean canManage;
    private boolean canMark;
    private final Calendar day = Calendar.getInstance();
    private final Map<String, String> marks = new HashMap<>();
    private final List<String> menteeUids = new ArrayList<>();
    private final List<String> menteeLabels = new ArrayList<>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_school_register);
        schoolId = getIntent().getStringExtra(EXTRA_SCHOOL_ID);
        classId = getIntent().getStringExtra(EXTRA_CLASS_ID);
        findViewById(R.id.schoolRegisterPrev).setOnClickListener(v -> shiftDay(-1));
        findViewById(R.id.schoolRegisterNext).setOnClickListener(v -> shiftDay(1));
        findViewById(R.id.schoolRegisterSave).setOnClickListener(v -> saveRegister());
        findViewById(R.id.schoolLearnerSave).setOnClickListener(v -> saveLearner());
        hideRegisterUntilLiveIsReady();
        bindDay();

        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        TextView status = findViewById(R.id.schoolRegisterStatus);
        if (user == null || schoolId == null || classId == null) {
            status.setText("Open a class to take the register.");
            return;
        }
        status.setText("Loading…");
        user.getIdToken(false).addOnSuccessListener(result -> {
            bearer = "Bearer " + result.getToken();
            loadClass();
        });
    }

    /** Register marking stays in the activity, hidden until live sessions are streamlined. */
    private void hideRegisterUntilLiveIsReady() {
        findViewById(R.id.schoolRegisterPrev).setVisibility(View.GONE);
        findViewById(R.id.schoolRegisterNext).setVisibility(View.GONE);
        findViewById(R.id.schoolRegisterDay).setVisibility(View.GONE);
        findViewById(R.id.schoolRegisterList).setVisibility(View.GONE);
        findViewById(R.id.schoolRegisterSave).setVisibility(View.GONE);
        View dayRow = (View) findViewById(R.id.schoolRegisterPrev).getParent();
        if (dayRow != null) dayRow.setVisibility(View.GONE);
    }

    private void shiftDay(int delta) {
        day.add(Calendar.DAY_OF_MONTH, delta);
        bindDay();
        if (bearer != null) loadRegister();
    }

    private void bindDay() {
        TextView label = findViewById(R.id.schoolRegisterDay);
        label.setText(dayString());
    }

    private String dayString() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(day.getTime());
    }

    private void loadClass() {
        TextView status = findViewById(R.id.schoolRegisterStatus);
        ApiClient.getLmsService().schoolClass(bearer, schoolId, classId)
                .enqueue(new Callback<LmsModels.MapEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.MapEnvelope> call, Response<LmsModels.MapEnvelope> response) {
                        LmsModels.MapEnvelope body = response.body();
                        if (body == null || !body.ok || body.data == null) {
                            status.setText(body != null && body.error != null ? body.error : "Could not open this class.");
                            return;
                        }
                        canManage = Boolean.TRUE.equals(body.data.get("canManage"));
                        findViewById(R.id.schoolLearnerAdd).setVisibility(canManage ? View.VISIBLE : View.GONE);
                        Object rawClass = body.data.get("class");
                        if (rawClass instanceof Map) {
                            TextView title = findViewById(R.id.schoolRegisterTitle);
                            title.setText(text(((Map<?, ?>) rawClass).get("name")));
                        }
                        bindLearners(body.data.get("learners"));
                        if (canManage) loadMentees();
                        loadRegister();
                    }

                    @Override
                    public void onFailure(Call<LmsModels.MapEnvelope> call, Throwable t) {
                        status.setText("Could not open this class.");
                    }
                });
    }

    private void bindLearners(Object raw) {
        StringBuilder parents = new StringBuilder();
        if (raw instanceof List) {
            for (Object item : (List<?>) raw) {
                if (!(item instanceof Map)) continue;
                Map<?, ?> learner = (Map<?, ?>) item;
                if (!"active".equals(text(learner.get("status")))) continue;
                String uid = text(learner.get("uid"));
                if (!marks.containsKey(uid)) marks.put(uid, "");
                String parentName = text(learner.get("parentName"));
                String parentPhone = text(learner.get("parentPhone"));
                if (!parentName.isEmpty() || !parentPhone.isEmpty()) {
                    if (parents.length() > 0) parents.append("\n");
                    parents.append(text(learner.get("displayName")))
                            .append(": ")
                            .append(parentName.isEmpty() ? "Parent" : parentName);
                    if (!parentPhone.isEmpty()) parents.append(" · ").append(parentPhone);
                }
            }
        }
        TextView parentView = findViewById(R.id.schoolRegisterParents);
        parentView.setText(parents.length() == 0
                ? "Parent contacts appear here after a learner is saved with a parent name or phone."
                : parents.toString());
    }

    private void loadRegister() {
        // Daily register stays implemented and hidden until live sessions are streamlined.
        if (findViewById(R.id.schoolRegisterList).getVisibility() != View.VISIBLE) {
            TextView status = findViewById(R.id.schoolRegisterStatus);
            status.setText("Learners and parent contacts");
            return;
        }
        TextView status = findViewById(R.id.schoolRegisterStatus);
        ApiClient.getLmsService().schoolClassRegister(bearer, schoolId, classId, dayString())
                .enqueue(new Callback<LmsModels.MapEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.MapEnvelope> call, Response<LmsModels.MapEnvelope> response) {
                        LmsModels.MapEnvelope body = response.body();
                        if (body == null || !body.ok || body.data == null) {
                            status.setText(body != null && body.error != null ? body.error : "Could not load the register.");
                            return;
                        }
                        canMark = Boolean.TRUE.equals(body.data.get("canMark"));
                        findViewById(R.id.schoolRegisterSave).setVisibility(canMark ? View.VISIBLE : View.GONE);
                        marks.clear();
                        Object raw = body.data.get("marks");
                        LinearLayout list = findViewById(R.id.schoolRegisterList);
                        list.removeAllViews();
                        if (raw instanceof List) {
                            for (Object item : (List<?>) raw) {
                                if (!(item instanceof Map)) continue;
                                Map<?, ?> mark = (Map<?, ?>) item;
                                String uid = text(mark.get("uid"));
                                String current = text(mark.get("status"));
                                marks.put(uid, current);
                                list.addView(registerRow(uid, text(mark.get("displayName")), current));
                            }
                        }
                        Object totals = body.data.get("totals");
                        if (totals instanceof Map) {
                            Map<?, ?> t = (Map<?, ?>) totals;
                            status.setText("Present " + text(t.get("present"))
                                    + " · Late " + text(t.get("late"))
                                    + " · Absent " + text(t.get("absent"))
                                    + " · Excused " + text(t.get("excused")));
                        } else {
                            status.setText("Mark each learner, then save.");
                        }
                    }

                    @Override
                    public void onFailure(Call<LmsModels.MapEnvelope> call, Throwable t) {
                        status.setText("Could not load the register.");
                    }
                });
    }

    private View registerRow(String uid, String name, String current) {
        LinearLayout block = new LinearLayout(this);
        block.setOrientation(LinearLayout.VERTICAL);
        block.setPadding(0, 12, 0, 12);
        TextView label = new TextView(this);
        label.setText(name);
        label.setTextColor(getColor(R.color.ink));
        block.addView(label);
        LinearLayout buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.HORIZONTAL);
        for (String status : STATUSES) {
            Button button = new Button(this);
            button.setAllCaps(false);
            button.setText(status);
            button.setEnabled(canMark);
            button.setOnClickListener(v -> {
                marks.put(uid, status);
                loadRegisterButtons(block, uid);
            });
            if (status.equals(current)) button.setAlpha(1f);
            else button.setAlpha(0.55f);
            buttons.addView(button);
        }
        block.addView(buttons);
        block.setTag(uid);
        return block;
    }

    private void loadRegisterButtons(LinearLayout block, String uid) {
        LinearLayout buttons = (LinearLayout) block.getChildAt(1);
        String current = marks.get(uid);
        for (int i = 0; i < buttons.getChildCount(); i++) {
            Button button = (Button) buttons.getChildAt(i);
            button.setAlpha(button.getText().toString().equals(current) ? 1f : 0.55f);
        }
    }

    private void saveRegister() {
        TextView status = findViewById(R.id.schoolRegisterStatus);
        List<Map<String, String>> payload = new ArrayList<>();
        for (Map.Entry<String, String> entry : marks.entrySet()) {
            if (entry.getValue() == null || entry.getValue().isEmpty()) continue;
            Map<String, String> row = new HashMap<>();
            row.put("uid", entry.getKey());
            row.put("status", entry.getValue());
            payload.add(row);
        }
        if (payload.isEmpty()) {
            status.setText("Mark at least one learner before saving.");
            return;
        }
        Map<String, Object> body = new HashMap<>();
        body.put("day", dayString());
        body.put("marks", payload);
        status.setText("Saving register…");
        ApiClient.getLmsService().putSchoolClassRegister(bearer, schoolId, classId, body)
                .enqueue(new Callback<LmsModels.MapEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.MapEnvelope> call, Response<LmsModels.MapEnvelope> response) {
                        LmsModels.MapEnvelope result = response.body();
                        if (result == null || !result.ok) {
                            status.setText(result != null && result.error != null ? result.error : "Could not save the register.");
                            return;
                        }
                        loadRegister();
                    }

                    @Override
                    public void onFailure(Call<LmsModels.MapEnvelope> call, Throwable t) {
                        status.setText("Could not save the register.");
                    }
                });
    }

    private void loadMentees() {
        ApiClient.getLmsService().classRosterOptions(bearer, schoolId)
                .enqueue(new Callback<LmsModels.MapEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.MapEnvelope> call, Response<LmsModels.MapEnvelope> response) {
                        menteeUids.clear();
                        menteeLabels.clear();
                        LmsModels.MapEnvelope body = response.body();
                        if (body != null && body.ok && body.data != null && body.data.get("mentees") instanceof List) {
                            for (Object item : (List<?>) body.data.get("mentees")) {
                                if (!(item instanceof Map)) continue;
                                Map<?, ?> mentee = (Map<?, ?>) item;
                                menteeUids.add(text(mentee.get("uid")));
                                menteeLabels.add(text(mentee.get("displayName")));
                            }
                        }
                        Spinner spinner = findViewById(R.id.schoolLearnerPick);
                        spinner.setAdapter(new ArrayAdapter<>(
                                SchoolRegisterActivity.this,
                                android.R.layout.simple_spinner_dropdown_item,
                                menteeLabels));
                    }

                    @Override
                    public void onFailure(Call<LmsModels.MapEnvelope> call, Throwable t) {
                        // Register still works if the student list fails.
                    }
                });
    }

    private void saveLearner() {
        TextView status = findViewById(R.id.schoolRegisterStatus);
        Spinner spinner = findViewById(R.id.schoolLearnerPick);
        int index = spinner.getSelectedItemPosition();
        if (index < 0 || index >= menteeUids.size()) {
            status.setText("Choose a student first.");
            return;
        }
        Map<String, Object> body = new HashMap<>();
        body.put("uid", menteeUids.get(index));
        body.put("admissionNumber", ((EditText) findViewById(R.id.schoolLearnerAdmission)).getText().toString().trim());
        body.put("kemisUpi", ((EditText) findViewById(R.id.schoolLearnerUpi)).getText().toString().trim());
        body.put("parentName", ((EditText) findViewById(R.id.schoolParentName)).getText().toString().trim());
        body.put("parentPhone", ((EditText) findViewById(R.id.schoolParentPhone)).getText().toString().trim());
        status.setText("Saving learner…");
        ApiClient.getLmsService().addSchoolClassLearner(bearer, schoolId, classId, body)
                .enqueue(new Callback<LmsModels.MapEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.MapEnvelope> call, Response<LmsModels.MapEnvelope> response) {
                        LmsModels.MapEnvelope result = response.body();
                        if (result == null || !result.ok) {
                            status.setText(result != null && result.error != null ? result.error : "Could not save the learner.");
                            return;
                        }
                        ((EditText) findViewById(R.id.schoolLearnerAdmission)).setText("");
                        ((EditText) findViewById(R.id.schoolLearnerUpi)).setText("");
                        ((EditText) findViewById(R.id.schoolParentName)).setText("");
                        ((EditText) findViewById(R.id.schoolParentPhone)).setText("");
                        loadClass();
                    }

                    @Override
                    public void onFailure(Call<LmsModels.MapEnvelope> call, Throwable t) {
                        status.setText("Could not save the learner.");
                    }
                });
    }

    private static String text(Object value) {
        if (value == null) return "";
        String raw = String.valueOf(value);
        return "null".equals(raw) ? "" : raw;
    }
}
