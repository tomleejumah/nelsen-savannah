package com.app.nisisiafrica;

import android.os.Bundle;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.Switch;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

import com.app.nisisiafrica.data.Model.LmsModels;
import com.app.nisisiafrica.data.remote.ApiClient;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

public class SchoolCertificateAccessActivity extends AppCompatActivity {
    private String bearer;
    private String schoolId;
    private final List<String> courseIds = new ArrayList<>();
    private final List<String> courseTitles = new ArrayList<>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_school_certificate_access);
        TextView status = findViewById(R.id.certificateAccessStatus);
        Button allow = findViewById(R.id.certificateAllow);
        Spinner courses = findViewById(R.id.certificateCourse);
        allow.setOnClickListener(v -> {
            EditText email = findViewById(R.id.certificateEmail);
            save(email.getText().toString().trim(), true);
        });
        courses.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(android.widget.AdapterView<?> parent, android.view.View view, int position, long id) {
                if (position > 0) loadStudents(courseIds.get(position));
            }

            @Override
            public void onNothingSelected(android.widget.AdapterView<?> parent) {}
        });

        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null) {
            status.setText("Sign in as a school admin.");
            return;
        }
        user.getIdToken(false).addOnSuccessListener(token -> {
            bearer = "Bearer " + token.getToken();
            ApiClient.getLmsService().me(bearer).enqueue(new Callback<LmsModels.MeEnvelope>() {
                @Override
                public void onResponse(Call<LmsModels.MeEnvelope> call, Response<LmsModels.MeEnvelope> response) {
                    LmsModels.MeEnvelope body = response.body();
                    if (body == null || body.data == null) {
                        status.setText("Could not load your school.");
                        return;
                    }
                    Object active = body.data.get("activeSchoolId");
                    Object school = body.data.get("schoolId");
                    schoolId = active != null ? String.valueOf(active) : (school != null ? String.valueOf(school) : "");
                    loadCourses();
                }

                @Override
                public void onFailure(Call<LmsModels.MeEnvelope> call, Throwable t) {
                    status.setText("Could not load your school.");
                }
            });
        });
    }

    private void loadCourses() {
        TextView status = findViewById(R.id.certificateAccessStatus);
        status.setText("Loading courses…");
        ApiClient.getLmsService().certificateExceptions(bearer, schoolId, null)
                .enqueue(new Callback<LmsModels.MapEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.MapEnvelope> call, Response<LmsModels.MapEnvelope> response) {
                        LmsModels.MapEnvelope body = response.body();
                        if (body == null || !body.ok || body.data == null) {
                            status.setText(body != null && body.error != null ? body.error : "Could not load courses.");
                            return;
                        }
                        courseIds.clear();
                        courseTitles.clear();
                        courseIds.add("");
                        courseTitles.add("Choose a course");
                        Object raw = body.data.get("courses");
                        if (raw instanceof List) {
                            for (Object item : (List<?>) raw) {
                                if (!(item instanceof Map)) continue;
                                Map<?, ?> course = (Map<?, ?>) item;
                                courseIds.add(String.valueOf(course.get("track_id")));
                                courseTitles.add(String.valueOf(course.get("title")));
                            }
                        }
                        Spinner spinner = findViewById(R.id.certificateCourse);
                        spinner.setAdapter(new ArrayAdapter<>(
                                SchoolCertificateAccessActivity.this,
                                android.R.layout.simple_spinner_dropdown_item,
                                courseTitles));
                        status.setText("Choose a course, then allow a student by email.");
                    }

                    @Override
                    public void onFailure(Call<LmsModels.MapEnvelope> call, Throwable t) {
                        status.setText("Could not load courses.");
                    }
                });
    }

    private void loadStudents(String trackId) {
        TextView status = findViewById(R.id.certificateAccessStatus);
        LinearLayout list = findViewById(R.id.certificateAccessList);
        list.removeAllViews();
        ApiClient.getLmsService().certificateExceptions(bearer, schoolId, trackId)
                .enqueue(new Callback<LmsModels.MapEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.MapEnvelope> call, Response<LmsModels.MapEnvelope> response) {
                        LmsModels.MapEnvelope body = response.body();
                        if (body == null || !body.ok || body.data == null) {
                            status.setText(body != null && body.error != null ? body.error : "Could not load students.");
                            return;
                        }
                        Object raw = body.data.get("students");
                        if (!(raw instanceof List) || ((List<?>) raw).isEmpty()) {
                            status.setText("No students on this course are below the pass mark.");
                            return;
                        }
                        status.setText("Turn a switch on to allow that certificate.");
                        for (Object item : (List<?>) raw) {
                            if (!(item instanceof Map)) continue;
                            Map<?, ?> student = (Map<?, ?>) item;
                            Switch toggle = new Switch(SchoolCertificateAccessActivity.this);
                            String email = String.valueOf(student.get("email"));
                            Object score = student.get("score");
                            toggle.setText(email + (score == null ? "  incomplete" : "  " + score + "%"));
                            toggle.setChecked(Boolean.TRUE.equals(student.get("enabled")));
                            toggle.setOnCheckedChangeListener((button, checked) -> {
                                if (button.isPressed()) save(email, checked);
                            });
                            list.addView(toggle);
                        }
                    }

                    @Override
                    public void onFailure(Call<LmsModels.MapEnvelope> call, Throwable t) {
                        status.setText("Could not load students.");
                    }
                });
    }

    private void save(String email, boolean enabled) {
        TextView status = findViewById(R.id.certificateAccessStatus);
        Spinner courses = findViewById(R.id.certificateCourse);
        int position = courses.getSelectedItemPosition();
        if (position <= 0 || email.isEmpty()) {
            status.setText("Choose a course and enter a student email.");
            return;
        }
        Map<String, Object> body = new HashMap<>();
        body.put("email", email);
        body.put("trackId", courseIds.get(position));
        body.put("enabled", enabled);
        ApiClient.getLmsService().setCertificateException(bearer, schoolId, body)
                .enqueue(new Callback<LmsModels.MapEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.MapEnvelope> call, Response<LmsModels.MapEnvelope> response) {
                        LmsModels.MapEnvelope result = response.body();
                        if (result == null || !result.ok) {
                            status.setText(result != null && result.error != null
                                    ? result.error
                                    : "Could not update certificate access.");
                            return;
                        }
                        status.setText(enabled
                                ? email + " can download this certificate."
                                : email + " can download this certificate only after reaching the pass mark.");
                        loadStudents(courseIds.get(position));
                    }

                    @Override
                    public void onFailure(Call<LmsModels.MapEnvelope> call, Throwable t) {
                        status.setText("Could not update certificate access.");
                    }
                });
    }
}
