package com.app.nisisiafrica;

import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.View;
import android.widget.Button;
import android.widget.ImageButton;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.VideoView;

import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.FileProvider;

import com.app.nisisiafrica.Utils.InAppMedia;
import com.app.nisisiafrica.Utils.ZoomImageView;
import com.bumptech.glide.Glide;
import com.github.barteksc.pdfviewer.PDFView;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;

public class MediaViewerActivity extends AppCompatActivity {
    public static final String EXTRA_URL = "url";
    public static final String EXTRA_TYPE = "type";
    public static final String EXTRA_MIME = "mime";
    public static final String EXTRA_TITLE = "title";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final OkHttpClient http = new OkHttpClient();
    private ZoomImageView image;
    private VideoView video;
    private PDFView pdf;
    private View audioBox;
    private View fileBox;
    private TextView status;
    private TextView titleView;
    private TextView audioTitle;
    private Button audioToggle;
    private TextView fileTitle;
    private TextView fileStatus;
    private MediaPlayer audioPlayer;
    private String url;
    private String type;
    private String mime;
    private String title;

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_media_viewer);

        url = getIntent().getStringExtra(EXTRA_URL);
        type = InAppMedia.guessType(url, getIntent().getStringExtra(EXTRA_TYPE), getIntent().getStringExtra(EXTRA_MIME));
        mime = getIntent().getStringExtra(EXTRA_MIME);
        title = getIntent().getStringExtra(EXTRA_TITLE);
        if (TextUtils.isEmpty(title)) title = InAppMedia.fileName(url, "Media");
        if (TextUtils.isEmpty(url)) {
            finish();
            return;
        }

        image = findViewById(R.id.mediaImage);
        video = findViewById(R.id.mediaVideo);
        pdf = findViewById(R.id.mediaPdf);
        audioBox = findViewById(R.id.mediaAudio);
        fileBox = findViewById(R.id.mediaFile);
        status = findViewById(R.id.mediaStatus);
        titleView = findViewById(R.id.mediaTitle);
        audioTitle = findViewById(R.id.mediaAudioTitle);
        audioToggle = findViewById(R.id.mediaAudioToggle);
        fileTitle = findViewById(R.id.mediaFileTitle);
        fileStatus = findViewById(R.id.mediaFileStatus);
        ImageButton close = findViewById(R.id.mediaClose);
        close.setOnClickListener(v -> finish());
        titleView.setText(title);

        switch (type) {
            case "image":
                showImage();
                break;
            case "video":
                showVideo();
                break;
            case "audio":
                showAudio();
                break;
            case "pdf":
                showPdf();
                break;
            default:
                showFile();
                break;
        }
    }

    private void showImage() {
        status.setVisibility(View.VISIBLE);
        image.setVisibility(View.VISIBLE);
        Glide.with(this)
                .load(url)
                .into(image);
        image.post(() -> status.setVisibility(View.GONE));
    }

    private void showVideo() {
        status.setText("Opening video…");
        video.setVisibility(View.VISIBLE);
        video.setVideoURI(Uri.parse(url));
        video.setOnPreparedListener(player -> {
            status.setVisibility(View.GONE);
            player.setLooping(false);
            video.start();
        });
        video.setOnErrorListener((mp, what, extra) -> {
            status.setText("Could not play this video");
            return true;
        });
        video.setOnClickListener(v -> {
            if (video.isPlaying()) video.pause();
            else video.start();
        });
    }

    private void showAudio() {
        status.setVisibility(View.GONE);
        audioBox.setVisibility(View.VISIBLE);
        audioTitle.setText(title);
        audioToggle.setOnClickListener(v -> toggleAudio());
        toggleAudio();
    }

    private void toggleAudio() {
        if (audioPlayer != null && audioPlayer.isPlaying()) {
            audioPlayer.pause();
            audioToggle.setText("Play");
            return;
        }
        if (audioPlayer != null) {
            audioPlayer.start();
            audioToggle.setText("Pause");
            return;
        }
        try {
            audioPlayer = new MediaPlayer();
            audioPlayer.setDataSource(url);
            audioPlayer.setOnPreparedListener(player -> {
                player.start();
                audioToggle.setText("Pause");
            });
            audioPlayer.setOnCompletionListener(player -> audioToggle.setText("Play"));
            audioPlayer.prepareAsync();
        } catch (Exception error) {
            Toast.makeText(this, "Could not play this audio", Toast.LENGTH_SHORT).show();
        }
    }

    private void showPdf() {
        status.setText("Opening PDF…");
        pdf.setVisibility(View.VISIBLE);
        executor.execute(() -> {
            try {
                File file = download(url, "viewer.pdf");
                runOnUiThread(() -> {
                    if (isFinishing()) return;
                    status.setVisibility(View.GONE);
                    pdf.fromFile(file)
                            .enableSwipe(true)
                            .enableDoubletap(true)
                            .spacing(8)
                            .load();
                });
            } catch (Exception error) {
                runOnUiThread(() -> status.setText("Could not open this PDF"));
            }
        });
    }

    private void showFile() {
        status.setVisibility(View.GONE);
        fileBox.setVisibility(View.VISIBLE);
        fileTitle.setText(title);
        fileStatus.setText("Opening in the app…");
        executor.execute(() -> {
            try {
                File file = download(url, safeName(title));
                String guessed = InAppMedia.guessType(file.getName(), type, mime);
                runOnUiThread(() -> {
                    if (isFinishing()) return;
                    if ("pdf".equals(guessed) || "image".equals(guessed) || "video".equals(guessed) || "audio".equals(guessed)) {
                        url = Uri.fromFile(file).toString();
                        type = guessed;
                        recreateViewer();
                        return;
                    }
                    fileStatus.setText("This file is ready in the app cache.");
                    try {
                        android.content.Intent intent = new android.content.Intent(android.content.Intent.ACTION_VIEW);
                        Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".provider", file);
                        intent.setDataAndType(uri, TextUtils.isEmpty(mime) ? "*/*" : mime);
                        intent.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(intent);
                    } catch (Exception ignored) {
                        fileStatus.setText("This file type cannot be previewed here.");
                    }
                });
            } catch (Exception error) {
                runOnUiThread(() -> fileStatus.setText("Could not open this file"));
            }
        });
    }

    private void recreateViewer() {
        getIntent().putExtra(EXTRA_URL, url);
        getIntent().putExtra(EXTRA_TYPE, type);
        recreate();
    }

    private File download(String source, String name) throws Exception {
        if (source.startsWith("file:")) {
            return new File(Uri.parse(source).getPath());
        }
        File out = new File(getCacheDir(), "media-" + Integer.toHexString(source.hashCode()) + "-" + name);
        if (out.exists() && out.length() > 0) return out;
        try (Response response = http.newCall(new Request.Builder().url(source).build()).execute()) {
            if (!response.isSuccessful() || response.body() == null) throw new IllegalStateException("download");
            try (InputStream in = response.body().byteStream();
                 OutputStream os = new FileOutputStream(out)) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) >= 0) os.write(buf, 0, n);
            }
        }
        return out;
    }

    private static String safeName(String value) {
        String name = TextUtils.isEmpty(value) ? "file" : value.replaceAll("[^A-Za-z0-9._-]", "_");
        return name.length() > 80 ? name.substring(name.length() - 80) : name;
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (video != null && video.isPlaying()) video.pause();
        if (audioPlayer != null && audioPlayer.isPlaying()) {
            audioPlayer.pause();
            if (audioToggle != null) audioToggle.setText("Play");
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        executor.shutdownNow();
        if (audioPlayer != null) {
            audioPlayer.release();
            audioPlayer = null;
        }
        if (pdf != null) pdf.recycle();
    }
}
