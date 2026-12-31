package com.app.nisisiafrica;

import android.content.Intent;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

import com.app.nisisiafrica.data.Model.LmsModels;
import com.app.nisisiafrica.data.remote.ApiClient;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

import okhttp3.ResponseBody;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

public class CertificatesActivity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_certificates);
        TextView status = findViewById(R.id.certificatesStatus);
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null) {
            status.setText("Sign in to see your certificates.");
            return;
        }
        user.getIdToken(false).addOnSuccessListener(result ->
                ApiClient.getLmsService().myCertificates("Bearer " + result.getToken())
                        .enqueue(new Callback<LmsModels.CertificatesEnvelope>() {
                            @Override
                            public void onResponse(Call<LmsModels.CertificatesEnvelope> call,
                                                   Response<LmsModels.CertificatesEnvelope> response) {
                                LmsModels.CertificatesEnvelope body = response.body();
                                if (body == null || !body.ok || body.data == null || body.data.certificates == null
                                        || body.data.certificates.isEmpty()) {
                                    status.setText(body != null && body.error != null
                                            ? body.error
                                            : "No certificates are available yet.");
                                    return;
                                }
                                status.setText("Tap a certificate to open it.");
                                bind(body.data.certificates, "Bearer " + result.getToken());
                            }

                            @Override
                            public void onFailure(Call<LmsModels.CertificatesEnvelope> call, Throwable t) {
                                status.setText("Could not load certificates.");
                            }
                        }));
    }

    private void bind(java.util.List<LmsModels.CertificateDto> certificates, String bearer) {
        LinearLayout list = findViewById(R.id.certificatesList);
        list.removeAllViews();
        for (LmsModels.CertificateDto certificate : certificates) {
            Button row = new Button(this);
            row.setAllCaps(false);
            row.setText((certificate.courseTitle == null ? "Course" : certificate.courseTitle)
                    + "\nOpen certificate");
            row.setOnClickListener(v -> openCertificate(bearer, certificate));
            list.addView(row);
        }
    }

    private void openCertificate(String bearer, LmsModels.CertificateDto certificate) {
        TextView status = findViewById(R.id.certificatesStatus);
        status.setText("Opening certificate…");
        ApiClient.getLmsService().downloadCertificate(bearer, certificate.trackId)
                .enqueue(new Callback<ResponseBody>() {
                    @Override
                    public void onResponse(Call<ResponseBody> call, Response<ResponseBody> response) {
                        if (!response.isSuccessful() || response.body() == null) {
                            status.setText("This certificate is locked.");
                            return;
                        }
                        try {
                            File file = new File(getCacheDir(), "certificate-" + certificate.trackId + ".pdf");
                            try (InputStream in = response.body().byteStream();
                                 FileOutputStream out = new FileOutputStream(file)) {
                                byte[] buf = new byte[8192];
                                int n;
                                while ((n = in.read(buf)) >= 0) out.write(buf, 0, n);
                            }
                            Intent intent = new Intent(CertificatesActivity.this, MediaViewerActivity.class);
                            intent.putExtra(MediaViewerActivity.EXTRA_URL, Uri.fromFile(file).toString());
                            intent.putExtra(MediaViewerActivity.EXTRA_TYPE, "pdf");
                            intent.putExtra(MediaViewerActivity.EXTRA_TITLE,
                                    certificate.courseTitle == null ? "Certificate" : certificate.courseTitle);
                            startActivity(intent);
                            status.setText("Tap a certificate to open it.");
                        } catch (Exception error) {
                            status.setText("Could not open this certificate.");
                        }
                    }

                    @Override
                    public void onFailure(Call<ResponseBody> call, Throwable t) {
                        status.setText("Could not download this certificate.");
                    }
                });
    }
}
