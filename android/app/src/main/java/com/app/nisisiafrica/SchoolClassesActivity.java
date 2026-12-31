package com.app.nisisiafrica;

import android.content.Intent;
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

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

public class SchoolClassesActivity extends AppCompatActivity {
    private String bearer;
    private String schoolId;
    private boolean canManage;
    private final List<String> teacherUids = new ArrayList<>();
    private final List<String> teacherLabels = new ArrayList<>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_school_classes);
        TextView status = findViewById(R.id.schoolClassesStatus);
        EditText year = findViewById(R.id.schoolClassYear);
        year.setText(String.valueOf(Calendar.getInstance().get(Calendar.YEAR)));
        findViewById(R.id.schoolClassSave).setOnClickListener(v -> saveClass());

        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null) {
            status.setText("Sign in to open classes.");
            return;
        }
        status.setText("Loading…");
        user.getIdToken(false).addOnSuccessListener(result -> {
            bearer = "Bearer " + result.getToken();
            ApiClient.getLmsService().me(bearer).enqueue(new Callback<LmsModels.MeEnvelope>() {
                @Override
                public void onResponse(Call<LmsModels.MeEnvelope> call, Response<LmsModels.MeEnvelope> response) {
                    LmsModels.MeEnvelope body = response.body();
                    if (body != null && body.data != null) {
                        Object active = body.data.get("activeSchoolId");
                        Object school = body.data.get("schoolId");
                        schoolId = active != null ? String.valueOf(active) : (school != null ? String.valueOf(school) : null);
                    }
                    if (schoolId == null || schoolId.isEmpty() || "null".equals(schoolId)) {
                        status.setText("Join a school to open classes.");
                        return;
                    }
                    loadClasses();
                }

                @Override
                public void onFailure(Call<LmsModels.MeEnvelope> call, Throwable t) {
                    status.setText("Could not load your school.");
                }
            });
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (bearer != null && schoolId != null) loadClasses();
    }

    private void loadClasses() {
        TextView status = findViewById(R.id.schoolClassesStatus);
        ApiClient.getLmsService().schoolClasses(bearer, schoolId)
                .enqueue(new Callback<LmsModels.MapEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.MapEnvelope> call, Response<LmsModels.MapEnvelope> response) {
                        LmsModels.MapEnvelope body = response.body();
                        if (body == null || !body.ok || body.data == null) {
                            status.setText(body != null && body.error != null ? body.error : "Could not load classes.");
                            return;
                        }
                        canManage = Boolean.TRUE.equals(body.data.get("canManage"));
                        findViewById(R.id.schoolClassCreate).setVisibility(canManage ? View.VISIBLE : View.GONE);
                        bindClasses(body.data.get("classes"));
                        if (canManage) loadTeachers();
                    }

                    @Override
                    public void onFailure(Call<LmsModels.MapEnvelope> call, Throwable t) {
                        status.setText("Could not load classes.");
                    }
                });
    }

    private void bindClasses(Object raw) {
        TextView status = findViewById(R.id.schoolClassesStatus);
        LinearLayout list = findViewById(R.id.schoolClassList);
        list.removeAllViews();
        if (!(raw instanceof List) || ((List<?>) raw).isEmpty()) {
            status.setText(canManage
                    ? "Create a class, then add learners and take today’s register."
                    : "No class is assigned to you yet.");
            return;
        }
        status.setText(((List<?>) raw).size() + " classes");
        for (Object item : (List<?>) raw) {
            if (!(item instanceof Map)) continue;
            Map<?, ?> schoolClass = (Map<?, ?>) item;
            Button row = new Button(this);
            String name = text(schoolClass.get("name"));
            String year = text(schoolClass.get("academicYear"));
            String count = text(schoolClass.get("learnerCount"));
            row.setAllCaps(false);
            row.setText(name + "\n" + year + " · " + count + " learners");
            String classId = text(schoolClass.get("classId"));
            row.setOnClickListener(v -> {
                Intent intent = new Intent(this, SchoolRegisterActivity.class);
                intent.putExtra(SchoolRegisterActivity.EXTRA_SCHOOL_ID, schoolId);
                intent.putExtra(SchoolRegisterActivity.EXTRA_CLASS_ID, classId);
                startActivity(intent);
            });
            list.addView(row);
        }
    }

    private void loadTeachers() {
        ApiClient.getLmsService().classRosterOptions(bearer, schoolId)
                .enqueue(new Callback<LmsModels.MapEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.MapEnvelope> call, Response<LmsModels.MapEnvelope> response) {
                        LmsModels.MapEnvelope body = response.body();
                        teacherUids.clear();
                        teacherLabels.clear();
                        teacherUids.add("");
                        teacherLabels.add("Unassigned");
                        if (body != null && body.ok && body.data != null && body.data.get("teachers") instanceof List) {
                            for (Object item : (List<?>) body.data.get("teachers")) {
                                if (!(item instanceof Map)) continue;
                                Map<?, ?> teacher = (Map<?, ?>) item;
                                teacherUids.add(text(teacher.get("uid")));
                                teacherLabels.add(text(teacher.get("displayName")));
                            }
                        }
                        Spinner spinner = findViewById(R.id.schoolClassTeacher);
                        spinner.setAdapter(new ArrayAdapter<>(
                                SchoolClassesActivity.this,
                                android.R.layout.simple_spinner_dropdown_item,
                                teacherLabels));
                    }

                    @Override
                    public void onFailure(Call<LmsModels.MapEnvelope> call, Throwable t) {
                        // Class list still works if teacher options fail.
                    }
                });
    }

    private void saveClass() {
        TextView status = findViewById(R.id.schoolClassesStatus);
        EditText grade = findViewById(R.id.schoolClassGrade);
        EditText stream = findViewById(R.id.schoolClassStream);
        EditText year = findViewById(R.id.schoolClassYear);
        Spinner teacher = findViewById(R.id.schoolClassTeacher);
        Map<String, Object> body = new HashMap<>();
        body.put("grade", grade.getText().toString().trim());
        body.put("stream", stream.getText().toString().trim());
        body.put("academicYear", year.getText().toString().trim());
        int index = teacher.getSelectedItemPosition();
        if (index >= 0 && index < teacherUids.size()) {
            body.put("classTeacherUid", teacherUids.get(index));
        }
        status.setText("Saving class…");
        ApiClient.getLmsService().createSchoolClass(bearer, schoolId, body)
                .enqueue(new Callback<LmsModels.MapEnvelope>() {
                    @Override
                    public void onResponse(Call<LmsModels.MapEnvelope> call, Response<LmsModels.MapEnvelope> response) {
                        LmsModels.MapEnvelope result = response.body();
                        if (result == null || !result.ok) {
                            status.setText(result != null && result.error != null ? result.error : "Could not save the class.");
                            return;
                        }
                        grade.setText("");
                        stream.setText("");
                        loadClasses();
                    }

                    @Override
                    public void onFailure(Call<LmsModels.MapEnvelope> call, Throwable t) {
                        status.setText("Could not save the class.");
                    }
                });
    }

    private static String text(Object value) {
        return value == null ? "" : String.valueOf(value);
    }
}
