package com.app.nisisiafrica.Utils;

import android.app.AlertDialog;
import android.view.View;
import android.widget.Toast;

import androidx.fragment.app.Fragment;

import com.app.nisisiafrica.PaymentActivity;
import com.app.nisisiafrica.data.Model.LmsModels;
import com.app.nisisiafrica.data.remote.ApiClient;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.Locale;
import java.util.Map;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/** School finances for staff, using the same API data as the web dashboard. */
public final class SchoolFinances {
    private SchoolFinances() {}

    private static boolean active(Fragment f, String uid) {
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        return f.isAdded() && f.getView() != null && user != null && uid.equals(user.getUid());
    }

    private static String str(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private static String str(JsonObject object, String key) {
        JsonElement value = object.get(key);
        return value == null || value.isJsonNull() ? "" : value.getAsString();
    }

    private static String money(JsonObject object, String key) {
        JsonElement value = object.get(key);
        double amount = value == null || value.isJsonNull() ? 0 : value.getAsDouble();
        return str(object, "currency") + " " + String.format(Locale.US, "%,.2f", amount / 100.0);
    }

    private static void toast(Fragment f, String message) {
        if (f.isAdded()) Toast.makeText(f.requireContext(), message, Toast.LENGTH_SHORT).show();
    }

    public static void bind(Fragment f, View row) {
        row.setVisibility(View.GONE);
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null) return;
        String uid = user.getUid();
        user.getIdToken(false).addOnSuccessListener(token -> {
            if (!active(f, uid)) return;
            String bearer = "Bearer " + token.getToken();
            ApiClient.getLmsService().me(bearer).enqueue(new Callback<LmsModels.MeEnvelope>() {
                @Override
                public void onResponse(Call<LmsModels.MeEnvelope> call, Response<LmsModels.MeEnvelope> response) {
                    if (!active(f, uid) || !response.isSuccessful() || response.body() == null
                            || response.body().data == null) return;
                    Map<String, Object> me = response.body().data;
                    String global = str(me.get("globalRole"));
                    String role = str(me.get("userRole"));
                    String school = str(me.get("activeSchoolId"));
                    if (school.isEmpty()) school = str(me.get("schoolId"));
                    boolean admin = "SuperAdmin".equals(global) || "Admin".equals(global)
                            || "SchoolAdmin".equals(role);
                    boolean mentor = "Mentor".equals(role);
                    if (!admin && !mentor) return;
                    if (admin && school.isEmpty() && "SuperAdmin".equals(global)) {
                        school = "nelsen-digital";
                    }
                    final String schoolId = school;
                    row.setVisibility(View.VISIBLE);
                    row.setOnClickListener(v -> {
                        if (!active(f, uid)) return;
                        if (!admin) {
                            new AlertDialog.Builder(f.requireContext())
                                    .setTitle("Your payouts")
                                    .setMessage("Revenue split and tutor payouts coming soon.")
                                    .setPositiveButton("Close", null)
                                    .show();
                            return;
                        }
                        if (schoolId.isEmpty()) {
                            toast(f, "Select a school to view its finances.");
                            return;
                        }
                        load(f, uid, schoolId);
                    });
                }

                @Override
                public void onFailure(Call<LmsModels.MeEnvelope> call, Throwable t) {
                    // Keep the entry hidden until the account can be verified.
                }
            });
        });
    }

    private static void load(Fragment f, String uid, String schoolId) {
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null) return;
        user.getIdToken(false).addOnSuccessListener(token -> {
            if (!active(f, uid)) return;
            ApiClient.getLmsService().schoolMoney("Bearer " + token.getToken(), schoolId)
                    .enqueue(new Callback<JsonObject>() {
                        @Override
                        public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                            if (!active(f, uid)) return;
                            JsonObject body = response.body();
                            if (!response.isSuccessful() || body == null || !body.has("data")
                                    || !body.get("data").isJsonObject()) {
                                toast(f, "Could not load finances.");
                                return;
                            }
                            JsonObject data = body.getAsJsonObject("data");
                            StringBuilder text = new StringBuilder("Revenue\n");
                            JsonArray totals = data.has("totals") && data.get("totals").isJsonArray()
                                    ? data.getAsJsonArray("totals") : new JsonArray();
                            if (totals.size() == 0) text.append("No course payments yet.\n");
                            for (JsonElement e : totals) {
                                JsonObject t = e.getAsJsonObject();
                                text.append(money(t, "netMinor")).append("\n")
                                        .append(str(t, "count")).append(" payment")
                                        .append("1".equals(str(t, "count")) ? "" : "s")
                                        .append(" · Refunded ").append(money(t, "refundedMinor")).append("\n");
                            }
                            JsonArray recent = data.has("recent") && data.get("recent").isJsonArray()
                                    ? data.getAsJsonArray("recent") : new JsonArray();
                            if (recent.size() > 0) {
                                text.append("\nRecent payments\n");
                                for (int i = 0; i < Math.min(10, recent.size()); i++) {
                                    JsonObject p = recent.get(i).getAsJsonObject();
                                    text.append(str(p, "courseTitle")).append(" · ")
                                            .append(money(p, "amountMinor")).append(" · ")
                                            .append(PaymentActivity.label(str(p, "status"))).append("\n");
                                }
                            }
                            String split = "Revenue split coming soon.";
                            if (data.has("revenueSplit") && data.get("revenueSplit").isJsonObject()) {
                                String message = str(data.getAsJsonObject("revenueSplit"), "message");
                                if (!message.isEmpty()) split = message;
                            }
                            text.append("\n").append(split).append("\nTutor payouts coming soon.");
                            new AlertDialog.Builder(f.requireContext())
                                    .setTitle("Finances")
                                    .setMessage(text.toString())
                                    .setPositiveButton("Close", null)
                                    .setNeutralButton("Refresh", (d, w) -> load(f, uid, schoolId))
                                    .show();
                        }

                        @Override
                        public void onFailure(Call<JsonObject> call, Throwable t) {
                            if (active(f, uid)) toast(f, "Could not load finances.");
                        }
                    });
        }).addOnFailureListener(e -> {
            if (active(f, uid)) toast(f, "Could not load finances.");
        });
    }
}
