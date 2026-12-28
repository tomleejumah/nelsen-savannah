package com.app.nisisiafrica;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import android.util.Log;

import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;

import java.io.IOException;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;

public class PinManager {
    private static final String TAG = "PinManager";
    private static final String PREFS_FILE = "secure_lock_prefs";
    private static final String HASH_PREFIX = "pin_hash_";
    private static final String SALT_PREFIX = "pin_salt_";
    private static final String LEGACY_PREFIX = "pin_";

    private static SharedPreferences getPrefs(Context ctx) throws Exception {
        try {
            return createEncryptedPrefs(ctx);
        } catch (GeneralSecurityException | IOException e) {
            Log.w(TAG, "Encrypted prefs unreadable; recreating", e);
            ctx.deleteSharedPreferences(PREFS_FILE);
            return createEncryptedPrefs(ctx);
        }
    }

    private static SharedPreferences createEncryptedPrefs(Context ctx) throws Exception {
        MasterKey masterKey = new MasterKey.Builder(ctx)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build();
        return EncryptedSharedPreferences.create(
                ctx, PREFS_FILE, masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        );
    }

    public static void savePin(Context ctx, String uid, String pin) throws Exception {
        byte[] salt = new byte[16];
        new SecureRandom().nextBytes(salt);
        String hash = strongHash(pin, salt);
        SharedPreferences prefs = getPrefs(ctx);
        prefs.edit()
                .putString(HASH_PREFIX + uid, hash)
                .putString(SALT_PREFIX + uid, Base64.encodeToString(salt, Base64.NO_WRAP))
                .remove(LEGACY_PREFIX + uid)
                .remove("fails_" + uid)
                .remove("locked_" + uid)
                .apply();
    }

    /** Milliseconds left before another attempt is allowed. */
    public static long lockedMillis(Context ctx, String uid) throws Exception {
        return Math.max(0, getPrefs(ctx).getLong("locked_" + uid, 0) - System.currentTimeMillis());
    }

    public static boolean verifyPin(Context ctx, String uid, String pin) throws Exception {
        if (lockedMillis(ctx, uid) > 0) return false;
        SharedPreferences prefs = getPrefs(ctx);
        String storedHash = prefs.getString(HASH_PREFIX + uid, null);
        String storedSalt = prefs.getString(SALT_PREFIX + uid, null);
        boolean ok;
        if (storedHash != null && storedSalt != null) {
            byte[] salt = Base64.decode(storedSalt, Base64.NO_WRAP);
            boolean strong = storedHash.startsWith("p2:");
            ok = storedHash.equals(strong ? strongHash(pin, salt) : hashPin(pin, salt));
            if (ok && !strong) savePin(ctx, uid, pin);
        } else {
            String legacyPin = prefs.getString(LEGACY_PREFIX + uid, null);
            ok = legacyPin != null && legacyPin.equals(pin);
            if (ok) savePin(ctx, uid, pin);
        }
        if (ok) {
            prefs.edit().remove("fails_" + uid).remove("locked_" + uid).apply();
        } else {
            int fails = prefs.getInt("fails_" + uid, 0) + 1;
            SharedPreferences.Editor editor = prefs.edit().putInt("fails_" + uid, fails);
            if (fails % 5 == 0) {
                // 30s after 5 misses, doubling up to 16 minutes
                long wait = 30_000L << Math.min(fails / 5 - 1, 5);
                editor.putLong("locked_" + uid, System.currentTimeMillis() + wait);
            }
            editor.apply();
        }
        return ok;
    }

    public static boolean hasPin(Context ctx, String uid) throws Exception {
        SharedPreferences prefs = getPrefs(ctx);
        return prefs.contains(HASH_PREFIX + uid) || prefs.contains(LEGACY_PREFIX + uid);
    }

    public static void clearPin(Context ctx, String uid) throws Exception {
        getPrefs(ctx).edit()
                .remove(HASH_PREFIX + uid)
                .remove(SALT_PREFIX + uid)
                .remove(LEGACY_PREFIX + uid)
                .remove("fails_" + uid)
                .remove("locked_" + uid)
                .apply();
    }

    private static String strongHash(String pin, byte[] salt) throws Exception {
        javax.crypto.spec.PBEKeySpec spec =
                new javax.crypto.spec.PBEKeySpec(pin.toCharArray(), salt, 120_000, 256);
        byte[] key = javax.crypto.SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
                .generateSecret(spec).getEncoded();
        return "p2:" + Base64.encodeToString(key, Base64.NO_WRAP);
    }

    private static String hashPin(String pin, byte[] salt) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        digest.update(salt);
        digest.update(pin.getBytes());
        byte[] hash = digest.digest();
        return Base64.encodeToString(hash, Base64.NO_WRAP);
    }
}
