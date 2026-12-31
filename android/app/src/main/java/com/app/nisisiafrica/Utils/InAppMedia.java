package com.app.nisisiafrica.Utils;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.text.TextUtils;
import android.webkit.MimeTypeMap;

import com.app.nisisiafrica.MediaViewerActivity;

import java.util.Locale;

public final class InAppMedia {
    private InAppMedia() {}

    public static void open(Context context, String url) {
        open(context, url, guessType(url, null), null, null);
    }

    public static void open(Context context, String url, String type) {
        open(context, url, type, null, null);
    }

    public static void open(Context context, String url, String type, String mimeType, String title) {
        if (context == null || TextUtils.isEmpty(url)) return;
        Intent intent = new Intent(context, MediaViewerActivity.class);
        intent.putExtra(MediaViewerActivity.EXTRA_URL, url);
        intent.putExtra(MediaViewerActivity.EXTRA_TYPE, guessType(url, type, mimeType));
        if (!TextUtils.isEmpty(mimeType)) intent.putExtra(MediaViewerActivity.EXTRA_MIME, mimeType);
        if (!TextUtils.isEmpty(title)) intent.putExtra(MediaViewerActivity.EXTRA_TITLE, title);
        if (!(context instanceof Activity)) {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        }
        context.startActivity(intent);
    }

    public static String guessType(String url, String hintedType) {
        return guessType(url, hintedType, null);
    }

    public static String guessType(String url, String hintedType, String mimeType) {
        String hint = hintedType == null ? "" : hintedType.toLowerCase(Locale.US);
        String mime = mimeType == null ? "" : mimeType.toLowerCase(Locale.US);
        String path = url == null ? "" : url.toLowerCase(Locale.US);
        int query = path.indexOf('?');
        if (query >= 0) path = path.substring(0, query);

        if (hint.contains("image") || mime.startsWith("image/") || endsWithAny(path, ".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp")) {
            return "image";
        }
        if (hint.contains("video") || mime.startsWith("video/") || endsWithAny(path, ".mp4", ".webm", ".mkv", ".3gp", ".mov")) {
            return "video";
        }
        if (hint.contains("audio") || mime.startsWith("audio/") || endsWithAny(path, ".mp3", ".m4a", ".aac", ".wav", ".ogg")) {
            return "audio";
        }
        if (hint.contains("pdf") || mime.contains("pdf") || path.endsWith(".pdf")) {
            return "pdf";
        }
        if (!TextUtils.isEmpty(mime)) {
            String ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime);
            if (ext != null) return guessType("file." + ext, null, null);
        }
        return TextUtils.isEmpty(hint) || "file".equals(hint) ? "file" : hint;
    }

    private static boolean endsWithAny(String path, String... suffixes) {
        for (String suffix : suffixes) {
            if (path.endsWith(suffix)) return true;
        }
        return false;
    }

    public static String fileName(String url, String fallback) {
        if (TextUtils.isEmpty(url)) return fallback;
        String name = Uri.parse(url).getLastPathSegment();
        if (TextUtils.isEmpty(name)) return fallback;
        int query = name.indexOf('?');
        return query >= 0 ? name.substring(0, query) : name;
    }
}
