package com.app.nisisiafrica;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

import com.app.nisisiafrica.data.remote.ApiClient;
import com.app.nisisiafrica.data.Model.LmsModels;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

public class SchoolDashboardActivity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_school_dashboard);
        View classes = findViewById(R.id.schoolDashClasses);
        classes.setVisibility(View.GONE);
        classes.setOnClickListener(v ->
                startActivity(new Intent(this, SchoolClassesActivity.class)));
        findViewById(R.id.schoolDashCertificates).setOnClickListener(v ->
                startActivity(new Intent(this, SchoolCertificateAccessActivity.class)));
        TextView status = findViewById(R.id.schoolDashStatus);
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null) {
            status.setText("Sign in to view the school dashboard.");
            return;
        }
        status.setText("Loading…");
        user.getIdToken(false).addOnSuccessListener(result -> {
            String bearer = "Bearer " + result.getToken();
            ApiClient.getLmsService().me(bearer).enqueue(new Callback<LmsModels.MeEnvelope>() {
                @Override
                public void onResponse(Call<LmsModels.MeEnvelope> call, Response<LmsModels.MeEnvelope> response) {
                    LmsModels.MeEnvelope body = response.body();
                    String schoolId = null;
                    if (body != null && body.data != null) {
                        Object active = body.data.get("activeSchoolId");
                        Object school = body.data.get("schoolId");
                        schoolId = active != null ? String.valueOf(active) : (school != null ? String.valueOf(school) : null);
                    }
                    if (schoolId == null || schoolId.isEmpty()) {
                        status.setText("Join a school to see its dashboard.");
                        return;
                    }
                    loadDashboard(bearer, schoolId);
                }

                @Override
                public void onFailure(Call<LmsModels.MeEnvelope> call, Throwable t) {
                    status.setText("Could not load your school.");
                }
            });
        });
    }

    private void loadDashboard(String bearer, String schoolId) {
        TextView status = findViewById(R.id.schoolDashStatus);
        ApiClient.getLmsService().schoolDashboard(bearer, schoolId)
                .enqueue(new Callback<LmsModels.MapEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.MapEnvelope> call, Response<LmsModels.MapEnvelope> response) {
                        LmsModels.MapEnvelope body = response.body();
                        if (body == null || !body.ok || body.data == null) {
                            status.setText(body != null && body.error != null ? body.error : "Could not load the dashboard.");
                            return;
                        }
                        bind(body.data);
                    }

                    @Override
                    public void onFailure(Call<LmsModels.MapEnvelope> call, Throwable t) {
                        status.setText("Could not load the dashboard.");
                    }
                });
    }

    private void bind(java.util.Map<String, Object> data) {
        TextView status = findViewById(R.id.schoolDashStatus);
        TextView counts = findViewById(R.id.schoolDashCounts);
        TextView risk = findViewById(R.id.schoolDashRisk);
        LinearLayout bars = findViewById(R.id.schoolDashBars);
        status.setText(String.valueOf(data.get("schoolName") == null ? "" : data.get("schoolName")));
        counts.setText("Students " + number(data.get("mentees"))
                + "   Mentors " + number(data.get("mentors"))
                + "   Courses " + courseCount(data.get("byCourse")));
        bars.removeAllViews();
        Object rawCourses = data.get("byCourse");
        if (rawCourses instanceof java.util.List) {
            for (Object item : (java.util.List<?>) rawCourses) {
                if (!(item instanceof java.util.Map)) continue;
                java.util.Map<?, ?> course = (java.util.Map<?, ?>) item;
                TextView label = new TextView(this);
                int percent = (int) Math.round(asDouble(course.get("avgPercent")));
                label.setText(String.valueOf(course.get("title")) + "  " + percent + "%");
                ProgressBar bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
                bar.setMax(100);
                bar.setProgress(Math.max(0, Math.min(100, percent)));
                bars.addView(label);
                bars.addView(bar);
            }
        }
        int atRisk = data.get("atRisk") instanceof java.util.List
                ? ((java.util.List<?>) data.get("atRisk")).size()
                : 0;
        risk.setText(atRisk == 0 ? "No learners are currently at risk." : atRisk + " learners are at risk.");
    }

    private static String number(Object value) {
        return String.valueOf(Math.round(asDouble(value)));
    }

    private static int courseCount(Object value) {
        return value instanceof java.util.List ? ((java.util.List<?>) value).size() : 0;
    }

    private static double asDouble(Object value) {
        if (value instanceof Number) return ((Number) value).doubleValue();
        try {
            return Double.parseDouble(String.valueOf(value));
        } catch (Exception ignored) {
            return 0;
        }
    }
}
