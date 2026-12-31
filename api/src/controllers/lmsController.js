import { getMe, getStoreHealth, updateMyProfile, listMyUploadedMaterials, listUploadedMaterials } from "../services/lmsMeService.js";
import {
  chatWithAssistant,
  getAssistantConfig,
  listAssistantHistory,
  updateAssistantSettings,
} from "../services/lmsAssistantService.js";
import {
  getLessonById,
  getModuleById,
  getTrackById,
  getTrackLessonOutline,
  getTracks,
} from "../services/lmsCatalogService.js";
import {
  enrollUser,
  getMyProgress,
  listMyEnrollments,
  patchLessonProgress,
  unenrollUser,
} from "../services/lmsEnrollmentService.js";
import { getPrimaryEngine } from "../db/lmsDb.js";
import { lmsErr, lmsOk } from "../utils/lmsResponse.js";
import path from "path";
import fs from "fs";

function profileFromReq(req) {
  return {
    uid: req.user.uid,
    email: req.user.email,
    displayName: req.user.displayName,
    photoUrl: req.user.photoUrl,
  };
}

export const getAssistant = handle("[GET /lms/assistant]", async () => getAssistantConfig());

export const getAssistantHistory = handle("[GET /lms/assistant/history]", async (req) =>
  listAssistantHistory(req.user.uid),
);

export const postAssistantChat = handle("[POST /lms/assistant/chat]", async (req) =>
  chatWithAssistant(profileFromReq(req), req.body || {}),
);

export const patchAssistantSettings = handle("[PATCH /lms/assistant/settings]", async (req) =>
  updateAssistantSettings(req.user.uid, req.body || {}),
);

export async function getLmsMe(req, res) {
  try {
    const result = await getMe(profileFromReq(req));
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[GET /lms/me]", err);
    return lmsErr(
      res,
      "Failed to load profile",
      500,
      getPrimaryEngine() || "sqlite",
    );
  }
}

export async function patchLmsMeProfile(req, res) {
  try {
    const result = await updateMyProfile(profileFromReq(req), req.body || {});
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[PATCH /lms/me/profile]", err);
    return lmsErr(
      res,
      err.message || "Failed to update profile",
      err.status || 500,
      getPrimaryEngine() || "sqlite",
    );
  }
}

export async function getMyUploadedMaterials(req, res) {
  try {
    const materials = await listMyUploadedMaterials(req.user.uid);
    return lmsOk(res, { materials }, getPrimaryEngine());
  } catch (err) {
    console.error("[GET /lms/me/materials]", err);
    return lmsErr(res, "Failed to load uploaded materials", 500, getPrimaryEngine() || "sqlite");
  }
}

export async function getUserUploadedMaterials(req, res) {
  try {
    const materials = await listUploadedMaterials(req.user.uid, req.params.uid);
    return lmsOk(res, { materials }, getPrimaryEngine());
  } catch (err) {
    console.error("[GET /lms/users/:uid/materials]", err);
    return lmsErr(res, "Failed to load uploaded materials", 500, getPrimaryEngine() || "sqlite");
  }
}

export async function patchActiveSchool(req, res) {
  try {
    const {
      setActiveSchool,
    } = await import("../services/lmsMembershipService.js");
    const result = await setActiveSchool(req.user.uid, req.body?.schoolId);
    try {
      const { default: admin } = await import("../config/firebase.js");
      await admin.database().ref(`lms/users/${req.user.uid}`).update({
        schoolId: result.data.activeSchoolId,
        activeSchoolId: result.data.activeSchoolId,
        userRole: result.data.activeSchoolRole,
        updatedAt: admin.database.ServerValue.TIMESTAMP,
      });
    } catch (err) {
      console.warn("[PATCH /lms/me/active-school] Firebase mirror:", err.message);
    }
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[PATCH /lms/me/active-school]", err);
    return lmsErr(
      res,
      err.message || "Failed to set school",
      err.status || 500,
      getPrimaryEngine() || "sqlite",
    );
  }
}

export async function getSchoolMoney(req, res) {
  try {
    const { loadUserRole } = await import("../middleware/lmsRoles.js");
    const { isSuperAdmin } = await import("../constants/lmsRoles.js");
    const role = await loadUserRole(req.user.uid);
    if (!isSuperAdmin(role)) {
      const { dbGet } = await import("../db/lmsDb.js");
      const membership = await dbGet(
        `SELECT id FROM school_memberships
         WHERE uid = ? AND school_id = ? AND status = 'active' AND role = 'SchoolAdmin'`,
        [req.user.uid, req.params.id],
      );
      if (!membership) {
        return lmsErr(res, "You cannot view finances for this school", 403, getPrimaryEngine());
      }
    }
    const { schoolMoneyStub } = await import(
      "../services/lmsMembershipService.js"
    );
    const data = await schoolMoneyStub(req.params.id);
    return lmsOk(res, data, getPrimaryEngine());
  } catch (err) {
    return lmsErr(res, err.message || "Failed", err.status || 500);
  }
}

export async function getSchoolTutorPayouts(req, res) {
  try {
    const { tutorPayoutsStub } = await import(
      "../services/lmsMembershipService.js"
    );
    const data = await tutorPayoutsStub(req.params.id);
    return lmsOk(res, data, getPrimaryEngine());
  } catch (err) {
    return lmsErr(res, err.message || "Failed", err.status || 500);
  }
}

export async function getLmsHealth(_req, res) {
  try {
    const health = await getStoreHealth();
    return lmsOk(res, health, health.engine || "sqlite");
  } catch (err) {
    return lmsErr(res, err.message, 500);
  }
}

export async function postYouTubeConnectUrl(req, res) {
  try {
    const svc = await import("../services/lmsYouTubeOAuthService.js");
    const data = await svc.createYouTubeConnectUrl(profileFromReq(req), req.body || {});
    return lmsOk(res, data, getPrimaryEngine());
  } catch (err) {
    console.error("[POST /lms/youtube/connect-url]", err);
    return lmsErr(res, err.message || "Could not start YouTube connection", err.status || 500);
  }
}

export async function getYouTubeConnection(req, res) {
  try {
    const svc = await import("../services/lmsYouTubeOAuthService.js");
    const data = await svc.getYouTubeConnection(profileFromReq(req), {
      schoolId: req.query.schoolId,
    });
    return lmsOk(res, data, getPrimaryEngine());
  } catch (err) {
    console.error("[GET /lms/youtube/connection]", err);
    return lmsErr(res, err.message || "Could not load YouTube connection", err.status || 500);
  }
}

export async function getYouTubeOAuthCallback(req, res) {
  try {
    if (req.query.error) {
      return res.status(400).type("text/plain").send(
        "YouTube connection cancelled: " + String(req.query.error_description || req.query.error),
      );
    }
    const svc = await import("../services/lmsYouTubeOAuthService.js");
    const data = await svc.completeYouTubeOAuth({
      code: req.query.code,
      state: req.query.state,
    });
    return res.type("text/plain").send(
      "YouTube connected: " + data.channelTitle + ". You can return to Nelsen.",
    );
  } catch (err) {
    console.error("[GET /lms/youtube/oauth/callback]", err);
    return res.status(err.status || 500).type("text/plain").send(
      "YouTube connection failed: " + (err.message || "Unknown error"),
    );
  }
}

export async function postYouTubeLive(req, res) {
  try {
    const svc = await import("../services/lmsYouTubeOAuthService.js");
    const data = await svc.createYouTubeLiveSession(profileFromReq(req), req.body || {});
    return lmsOk(res, data, getPrimaryEngine());
  } catch (err) {
    console.error("[POST /lms/youtube/live]", err);
    return lmsErr(res, err.message || "Could not create YouTube live", err.status || 500);
  }
}

export async function postStoryView(req, res) {
  try {
    const { recordStoryView } = await import("../services/lmsStoryViewService.js");
    const data = await recordStoryView(profileFromReq(req), req.params.storyId);
    return lmsOk(res, data, "firebase");
  } catch (err) {
    console.error("[POST /lms/stories/:storyId/view]", err);
    return lmsErr(res, err.message || "Failed to record story view", err.status || 500, "firebase");
  }
}

export async function getStoryViewers(req, res) {
  try {
    const { listStoryViewers } = await import("../services/lmsStoryViewService.js");
    const data = await listStoryViewers(profileFromReq(req), req.params.storyId);
    return lmsOk(res, data, "firebase");
  } catch (err) {
    console.error("[GET /lms/stories/:storyId/viewers]", err);
    return lmsErr(res, err.message || "Failed to load story viewers", err.status || 500, "firebase");
  }
}

/** Authenticated — any role. Latest Android APK metadata for sideload. */
export async function getAndroidAppRelease(_req, res) {
  try {
    const {
      getAndroidReleaseMeta,
    } = await import("../services/lmsAppReleaseService.js");
    return lmsOk(res, getAndroidReleaseMeta(), getPrimaryEngine());
  } catch (err) {
    return lmsErr(res, err.message || "Failed", 500);
  }
}

/**
 * Authenticated — mint a short-lived URL the browser can navigate to
 * (native download progress: size + %).
 */
export async function postAndroidAppDownloadUrl(req, res) {
  try {
    const {
      getAndroidReleaseMeta,
      androidApkDownloadUrlFor,
    } = await import("../services/lmsAppReleaseService.js");
    const meta = getAndroidReleaseMeta();
    if (!meta.available) {
      return lmsErr(res, "Android APK not published yet", 404);
    }
    const signed = androidApkDownloadUrlFor(req.user.uid);
    return lmsOk(
      res,
      {
        ...meta,
        downloadUrl: signed.url,
        downloadExpiresAt: signed.expiresAt,
      },
      getPrimaryEngine(),
    );
  } catch (err) {
    return lmsErr(res, err.message || "Failed", 500);
  }
}

/** Public (signed query) — stream APK so the browser owns the download UI. */
export async function downloadAndroidAppFile(req, res) {
  try {
    const {
      getAndroidReleaseMeta,
      openAndroidApkStream,
      verifyAndroidApkToken,
    } = await import("../services/lmsAppReleaseService.js");
    const uid = String(req.query.uid || "");
    const token = String(req.query.token || "");
    if (!verifyAndroidApkToken(uid, token)) {
      return lmsErr(res, "Invalid or expired download link", 401);
    }
    const meta = getAndroidReleaseMeta();
    if (!meta.available) {
      return lmsErr(res, "Android APK not published yet", 404);
    }
    const opened = openAndroidApkStream();
    if (!opened) {
      return lmsErr(res, "Android APK not published yet", 404);
    }
    const downloadName = `nelsen-savannah-${meta.versionName || "latest"}.apk`;
    res.setHeader("Content-Type", "application/vnd.android.package-archive");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${downloadName}"`,
    );
    res.setHeader("Content-Length", String(opened.size));
    res.setHeader("Cache-Control", "private, no-store");
    opened.stream.on("error", (err) => {
      console.error("[GET /lms/app/android/file]", err);
      if (!res.headersSent) res.status(500).end();
      else res.destroy(err);
    });
    return opened.stream.pipe(res);
  } catch (err) {
    return lmsErr(res, err.message || "Failed", 500);
  }
}

/** Authenticated stream (legacy / API clients). Prefer signed /file for browsers. */
export async function downloadAndroidApp(req, res) {
  try {
    const {
      getAndroidReleaseMeta,
      openAndroidApkStream,
    } = await import("../services/lmsAppReleaseService.js");
    const meta = getAndroidReleaseMeta();
    if (!meta.available) {
      return lmsErr(res, "Android APK not published yet", 404);
    }
    let opened = openAndroidApkStream();
    if (!opened) {
      return lmsErr(res, "Android APK not published yet", 404);
    }
    const downloadName = `nelsen-savannah-${meta.versionName || "latest"}.apk`;
    res.setHeader("Content-Type", "application/vnd.android.package-archive");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${downloadName}"`,
    );
    res.setHeader("Accept-Ranges", "bytes");
    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\\d+)-$/.exec(range);
      if (!match || Number(match[1]) >= opened.size) {
        opened.stream.destroy();
        res.setHeader("Content-Range", `bytes */${opened.size}`);
        return res.status(416).end();
      }
      const start = Number(match[1]);
      opened.stream.destroy();
      opened = openAndroidApkStream(start);
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${opened.size - 1}/${opened.size}`);
      res.setHeader("Content-Length", String(opened.size - start));
    } else {
      res.setHeader("Content-Length", String(opened.size));
    }
    res.setHeader("Cache-Control", "private, no-store");
    opened.stream.on("error", (err) => {
      console.error("[GET /lms/app/android/download]", err);
      if (!res.headersSent) res.status(500).end();
      else res.destroy(err);
    });
    return opened.stream.pipe(res);
  } catch (err) {
    return lmsErr(res, err.message || "Failed", 500);
  }
}

export async function listTracks(req, res) {
  try {
    const result = await getTracks(req.user?.uid || null, {
      audience: req.query.audience,
      enrolled: req.query.enrolled,
      schoolId: req.query.schoolId,
    });
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[GET /lms/tracks]", err);
    return lmsErr(res, "Failed to list tracks", 500, getPrimaryEngine());
  }
}

export async function getTrack(req, res) {
  try {
    const result = await getTrackById(req.user?.uid || null, req.params.trackId);
    if (result.notFound) {
      return lmsErr(res, "Track not found", 404, result.source);
    }
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[GET /lms/tracks/:id]", err);
    return lmsErr(res, "Failed to load track", 500, getPrimaryEngine());
  }
}

export async function getTrackOutline(req, res) {
  try {
    const result = await getTrackLessonOutline(req.user.uid, req.params.trackId);
    if (result.notFound) {
      return lmsErr(res, "Course not found", 404, result.source);
    }
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[GET /lms/tracks/:id/lessons]", err);
    return lmsErr(res, err.message || "Could not load course outline",
      err.status || 500, getPrimaryEngine());
  }
}

export async function getModule(req, res) {
  try {
    const result = await getModuleById(req.user.uid, req.params.moduleId);
    if (result.notFound) {
      return lmsErr(res, "Module not found", 404, result.source);
    }
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[GET /lms/modules/:id]", err);
    return lmsErr(res, err.message || "Failed to load module", err.status || 500, getPrimaryEngine());
  }
}

export async function getLesson(req, res) {
  try {
    const result = await getLessonById(req.user.uid, req.params.lessonId);
    if (result.notFound) {
      return lmsErr(res, "Lesson not found", 404, result.source);
    }
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[GET /lms/lessons/:id]", err);
    return lmsErr(res, err.message || "Failed to load lesson", err.status || 500, getPrimaryEngine());
  }
}

export async function postEnrollment(req, res) {
  try {
    const result = await enrollUser(profileFromReq(req), {
      trackId: req.body?.trackId,
      platform: req.body?.platform || "web",
    });
    return lmsOk(res, result.data, result.source, 201);
  } catch (err) {
    console.error("[POST /lms/enrollments]", err);
    return lmsErr(
      res,
      err.message || "Enroll failed",
      err.status || 500,
      getPrimaryEngine(),
      err.details || null,
    );
  }
}

export async function getMyEnrollments(req, res) {
  try {
    const result = await listMyEnrollments(req.user.uid);
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[GET /lms/enrollments/me]", err);
    return lmsErr(res, "Failed to list enrollments", 500, getPrimaryEngine());
  }
}

export async function deleteEnrollment(req, res) {
  try {
    const result = await unenrollUser(req.user.uid, req.params.trackId);
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[DELETE /lms/enrollments/:trackId]", err);
    return lmsErr(
      res,
      err.message || "Unenroll failed",
      err.status || 500,
      getPrimaryEngine(),
    );
  }
}

export async function patchProgress(req, res) {
  try {
    const result = await patchLessonProgress(
      profileFromReq(req),
      req.params.lessonId,
      req.body || {},
    );
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[PATCH /lms/progress/:lessonId]", err);
    return lmsErr(
      res,
      err.message || "Progress update failed",
      err.status || 500,
      getPrimaryEngine(),
    );
  }
}

export async function postProgressSync(req, res) {
  try {
    const idempotencyKey = String(req.get("Idempotency-Key") || "").trim();
    if (!idempotencyKey || idempotencyKey.length > 128) {
      return lmsErr(res, "Valid Idempotency-Key header required", 400, getPrimaryEngine());
    }
    const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
    if (updates.length === 0 || updates.length > 100) {
      return lmsErr(res, "updates must contain 1 to 100 progress records", 400, getPrimaryEngine());
    }

    const { dbGet, dbRun } = await import("../db/lmsDb.js");
    await dbRun(`CREATE TABLE IF NOT EXISTS progress_sync_requests (
      uid TEXT NOT NULL, idempotency_key TEXT NOT NULL, response_json TEXT NOT NULL,
      created_at BIGINT NOT NULL, PRIMARY KEY (uid, idempotency_key)
    )`);
    const prior = await dbGet(
      "SELECT response_json FROM progress_sync_requests WHERE uid = ? AND idempotency_key = ?",
      [req.user.uid, idempotencyKey],
    );
    if (prior) return lmsOk(res, JSON.parse(prior.response_json), getPrimaryEngine());

    const results = [];
    for (const item of updates) {
      const lessonId = String(item?.lessonId || "");
      if (!lessonId) return lmsErr(res, "Every update requires lessonId", 400, getPrimaryEngine());
      const result = await patchLessonProgress(profileFromReq(req), lessonId, item.progress || {});
      results.push(result.data);
    }
    const data = { idempotencyKey, results };
    await dbRun(
      "INSERT INTO progress_sync_requests (uid, idempotency_key, response_json, created_at) VALUES (?, ?, ?, ?)",
      [req.user.uid, idempotencyKey, JSON.stringify(data), Date.now()],
    );
    return lmsOk(res, data, getPrimaryEngine());
  } catch (err) {
    console.error("[POST /lms/progress/sync]", err);
    return lmsErr(res, err.message || "Progress sync failed", err.status || 500, getPrimaryEngine());
  }
}

export async function getProgressMe(req, res) {
  try {
    const result = await getMyProgress(req.user.uid, {
      trackId: req.query.trackId,
    });
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[GET /lms/progress/me]", err);
    return lmsErr(res, "Failed to load progress", 500, getPrimaryEngine());
  }
}

export async function uploadMedia(req, res) {
  try {
    const { saveUploadedMedia } = await import("../services/lmsMediaService.js");
    const { dbGet } = await import("../db/lmsDb.js");
    const roleRow = await dbGet("SELECT role FROM roles WHERE uid = ?", [
      req.user.uid,
    ]);
    const result = await saveUploadedMedia({
      uid: req.user.uid,
      role: roleRow?.role,
      file: req.file,
      lessonId: req.body?.lessonId || null,
    });
    return lmsOk(res, result.data, result.source, 201);
  } catch (err) {
    console.error("[POST /lms/media/upload]", err);
    return lmsErr(
      res,
      err.message || "Upload failed",
      err.status || 500,
      getPrimaryEngine(),
    );
  }
}

export async function getMedia(req, res) {
  try {
    const { getMediaStatus } = await import("../services/lmsMediaService.js");
    const result = await getMediaStatus(req.params.mediaId);
    if (result.notFound) {
      return lmsErr(res, "Media not found", 404, result.source);
    }
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[GET /lms/media/:id]", err);
    return lmsErr(res, "Failed to load media", 500, getPrimaryEngine());
  }
}

export async function postMediaUploadUrl(req, res) {
  try {
    const { createUploadTicket } = await import(
      "../services/lmsMediaService.js"
    );
    const body = req.body || {};
    const result = await createUploadTicket({
      uid: req.user.uid,
      role: req.user.role,
      filename: body.filename,
      contentType: body.contentType,
      sizeBytes: body.sizeBytes,
      scope: body.scope || (body.lessonId ? "lesson" : "misc"),
      scopeId: body.scopeId || body.lessonId || null,
      schoolId: body.schoolId,
      durationSeconds: body.durationSeconds,
    });
    return lmsOk(res, result.data, result.source, 201);
  } catch (err) {
    console.error("[POST /lms/media/upload-url]", err);
    return lmsErr(
      res,
      err.message || "Could not create upload URL",
      err.status || 500,
      getPrimaryEngine(),
    );
  }
}

export async function postMediaFinalize(req, res) {
  try {
    const { finalizeUpload } = await import("../services/lmsMediaService.js");
    const result = await finalizeUpload({
      uid: req.user.uid,
      role: req.user.role,
      mediaId: req.params.mediaId,
      durationSeconds: req.body?.durationSeconds,
    });
    return lmsOk(res, result.data, result.source);
  } catch (err) {
    console.error("[POST /lms/media/:id/finalize]", err);
    return lmsErr(
      res,
      err.message || "Finalize failed",
      err.status || 500,
      getPrimaryEngine(),
    );
  }
}

export async function getMediaPlaybackUrl(req, res) {
  try {
    const { resolvePlaybackUrl } = await import(
      "../services/lmsMediaService.js"
    );
    const result = await resolvePlaybackUrl(req.params.mediaId, req.user.uid);
    return lmsOk(res, result, getPrimaryEngine());
  } catch (err) {
    if (!err.status || err.status >= 500) {
      console.error("[GET /lms/media/:id/url]", err);
    }
    return lmsErr(
      res,
      err.message || "Could not sign playback URL",
      err.status || 500,
      getPrimaryEngine(),
    );
  }
}

/**
 * Disk-driver blob endpoint. Stands in for the bucket when driver=local: the
 * signature in the query string is what makes the URL time-limited, exactly as
 * a presigned S3 URL would be. Not mounted behind Bearer auth so <video> and
 * ExoPlayer can issue Range requests directly.
 */
export async function mediaBlob(req, res) {
  try {
    const { verifyLocalBlobSignature, resolveLocalPath } = await import(
      "../services/storage/localDriver.js"
    );
    const { key, mode, exp, sig } = req.query;
    const method = req.method === "PUT" ? "put" : "get";
    if (mode !== method) {
      return res.status(403).json({ error: "Signature mode mismatch" });
    }
    if (!verifyLocalBlobSignature({ objectKey: key, mode, exp, sig })) {
      return res.status(403).json({ error: "Invalid or expired signature" });
    }
    const abs = resolveLocalPath(key);

    if (method === "put") {
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      const sink = fs.createWriteStream(abs);
      req.pipe(sink);
      sink.on("finish", () => res.status(200).json({ ok: true }));
      sink.on("error", (err) => {
        console.error("[PUT /lms/media/blob]", err);
        res.status(500).json({ error: "Write failed" });
      });
      return undefined;
    }

    if (!fs.existsSync(abs)) {
      return res.status(404).json({ error: "Object not found" });
    }
    const { applyInlineHeaders, inlineHeaderMap } = await import(
      "../services/storage/inlineHeaders.js"
    );
    const blobMeta = {
      filename: path.basename(String(key)),
      objectKey: key,
    };
    applyInlineHeaders(res, blobMeta);
    return res.sendFile(abs, { headers: inlineHeaderMap(blobMeta) });
  } catch (err) {
    console.error("[/lms/media/blob]", err);
    return res
      .status(err.status || 500)
      .json({ error: err.message || "Blob request failed" });
  }
}

export async function postMediaReap(req, res) {
  try {
    const { reapOrphanedMedia } = await import(
      "../services/lmsMediaReaper.js"
    );
    const summary = await reapOrphanedMedia({
      pruneOrphanFiles:
        req.body?.pruneOrphanFiles === true ? true : undefined,
    });
    return lmsOk(res, summary, getPrimaryEngine());
  } catch (err) {
    console.error("[POST /lms/admin/media/reap]", err);
    return lmsErr(res, err.message || "Reap failed", 500, getPrimaryEngine());
  }
}

/** Signed play — query uid+token (no Bearer) so <video>/ExoPlayer can load. */
export async function playMedia(req, res) {
  try {
    const {
      getMediaFileRow,
      userMayPlayMedia,
      verifyMediaPlayToken,
    } = await import("../services/lmsMediaService.js");
    const mediaId = req.params.mediaId;
    const uid = req.query.uid;
    const token = req.query.token;
    if (!uid || !token || !verifyMediaPlayToken(mediaId, uid, token)) {
      return res.status(403).json({ error: "Invalid or expired playback token" });
    }
    if (!(await userMayPlayMedia(uid, mediaId))) {
      return res.status(403).json({ error: "Not enrolled" });
    }
    const row = await getMediaFileRow(mediaId);
    if (!row) {
      return res.status(404).json({ error: "Media not found" });
    }
    const { applyInlineHeaders, inlineHeaderMap } = await import(
      "../services/storage/inlineHeaders.js"
    );
    const assetMeta = {
      mimeType: row.mime_type,
      filename: row.filename,
      objectKey: row.object_key,
    };
    applyInlineHeaders(res, assetMeta);

    if (row.storage_path) {
      const abs = path.isAbsolute(row.storage_path)
        ? row.storage_path
        : path.resolve(process.cwd(), row.storage_path);
      if (fs.existsSync(abs)) {
        return res.sendFile(abs, { headers: inlineHeaderMap(assetMeta) });
      }
    }

    if (row.object_key) {
      const { getStorageDriver } = await import("../services/storage/index.js");
      const driver = getStorageDriver();
      if (typeof driver.getObject === "function") {
        const obj = await driver.getObject({ objectKey: row.object_key });
        if (!obj?.body) {
          return res.status(404).json({ error: "File missing" });
        }
        if (obj.contentLength) {
          res.setHeader("Content-Length", String(obj.contentLength));
        }
        const body = obj.body;
        if (typeof body.pipe === "function") {
          return body.pipe(res);
        }
        const { Readable } = await import("node:stream");
        return Readable.fromWeb(body).pipe(res);
      }
    }

    return res.status(404).json({ error: "File missing" });
  } catch (err) {
    console.error("[GET /lms/media/:id/play]", err);
    return res.status(500).json({ error: "Playback failed" });
  }
}

function handle(label, fn) {
  return async (req, res) => {
    try {
      const result = await fn(req);
      const status = result.status || 200;
      return lmsOk(res, result.data, result.source || getPrimaryEngine(), status);
    } catch (err) {
      console.error(label, err);
      return lmsErr(
        res,
        err.message || "Error",
        err.status || 500,
        getPrimaryEngine(),
        err.details || null,
      );
    }
  };
}

export const postSubmission = handle("[POST /lms/submissions]", async (req) => {
  const { createSubmission } = await import("../services/lmsSubmissionService.js");
  const result = await createSubmission(profileFromReq(req), req.body || {});
  return { ...result, status: 201 };
});

export const getMySubmissions = handle("[GET /lms/submissions/me]", async (req) => {
  const { listMySubmissions } = await import("../services/lmsSubmissionService.js");
  return listMySubmissions(req.user.uid, {
    trackId: req.query.trackId,
    status: req.query.status,
  });
});

export const getSubmissionQueue = handle("[GET /lms/submissions/queue]", async (req) => {
  const { listSubmissionQueue } = await import("../services/lmsSubmissionService.js");
  return listSubmissionQueue(req.user.uid);
});

export const markSubmission = handle("[PATCH /lms/submissions/:id/mark]", async (req) => {
  const { markSubmission: mark } = await import("../services/lmsSubmissionService.js");
  return mark(profileFromReq(req), req.params.id, req.body || {});
});

export const verifyCertificate = handle("[GET /lms/certificates/verify/:uid/:trackId]", async (req) => {
  const { verifyCertificate: verify } = await import("../services/lmsCertificateService.js");
  return { data: await verify(req.params.uid, req.params.trackId), source: getPrimaryEngine() };
});

export const getCertificatesMe = handle("[GET /lms/certificates/me]", async (req) => {
  const { listMyCertificates } = await import("../services/lmsCertificateService.js");
  return listMyCertificates(req.user.uid);
});

export const listCertificateExceptions = handle(
  "[GET /lms/schools/:id/certificate-exceptions]",
  async (req) => {
    const { listCertificateExceptions: list } = await import(
      "../services/lmsCertificateExceptionService.js"
    );
    return list(req.user.uid, req.params.id, String(req.query.trackId || "").trim());
  },
);

export const putCertificateException = handle(
  "[PUT /lms/schools/:id/certificate-exceptions]",
  async (req) => {
    const { setCertificateException } = await import(
      "../services/lmsCertificateExceptionService.js"
    );
    return setCertificateException(req.user.uid, req.params.id, req.body || {});
  },
);

export async function downloadMyCertificate(req, res) {
  try {
    const { getMyCertificatePdf } = await import("../services/lmsCertificateService.js");
    const { pdf, filename } = await getMyCertificatePdf(req.user.uid, req.params.trackId);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", String(pdf.length));
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).send(pdf);
  } catch (err) {
    console.error("[GET /lms/certificates/:trackId/download]", err);
    return lmsErr(
      res,
      err.message || "Could not download certificate",
      err.status || 500,
      getPrimaryEngine(),
    );
  }
}

export const likeTrack = handle("[POST /lms/tracks/:trackId/like]", async (req) => {
  const { toggleTrackLike } = await import("../services/lmsAdminService.js");
  return toggleTrackLike(req.user.uid, req.params.trackId, req.body?.liked);
});

export const getTrackIdeConfig = handle("[GET /lms/tracks/:trackId/ide]", async (req) => {
  const { getTrackIdeConfig: getConfig } = await import("../services/lmsLabService.js");
  const data = await getConfig(req.user.uid, req.params.trackId);
  return { data, source: getPrimaryEngine() };
});

export const runTrackIde = handle("[POST /lms/tracks/:trackId/ide/run]", async (req) => {
  const { runTrackIde: run } = await import("../services/lmsLabService.js");
  const data = await run(req.user.uid, req.params.trackId, req.body || {});
  return { data, source: getPrimaryEngine() };
});

export const runLessonLab = handle("[POST /lms/lessons/:lessonId/run]", async (req) => {
  const { runLessonLab: run } = await import("../services/lmsLabService.js");
  const data = await run(req.user.uid, req.params.lessonId, req.body || {});
  return { data, source: getPrimaryEngine() };
});

export const submitQuiz = handle("[POST /lms/lessons/:lessonId/quiz]", async (req) => {
  const { submitQuiz: submit } = await import("../services/lmsAdminService.js");
  return submit(profileFromReq(req), req.params.lessonId, req.body || {});
});

export const postCheckout = handle("[POST /lms/checkout]", async (req) => {
  const svc = await import("../services/lmsLearningCommerceService.js");
  const result = await svc.checkout(
    { ...profileFromReq(req), anonymous: Boolean(req.user.anonymous) },
    req.body || {},
  );
  return { ...result, status: 201 };
});

export const getMyPurchases = handle("[GET /lms/purchases/me]", async (req) => {
  const svc = await import("../services/lmsLearningCommerceService.js");
  return svc.listMyPurchases(req.user.uid);
});

export const listCohorts = handle(
  "[GET /lms/schools/:id/cohorts]",
  async (req) => {
    const svc = await import("../services/lmsLearningCommerceService.js");
    return svc.listSchoolCohorts(req.user.uid, req.params.id);
  },
);

export const postCohort = handle(
  "[POST /lms/schools/:id/cohorts]",
  async (req) => {
    const svc = await import("../services/lmsLearningCommerceService.js");
    const result = await svc.createCohort(
      req.user.uid,
      req.params.id,
      req.body || {},
    );
    return { ...result, status: 201 };
  },
);

export const postCohortMember = handle(
  "[POST /lms/schools/:id/cohorts/:cohortId/members]",
  async (req) => {
    const svc = await import("../services/lmsLearningCommerceService.js");
    const result = await svc.addCohortMember(
      req.user.uid,
      req.params.id,
      req.params.cohortId,
      req.body || {},
    );
    return { ...result, status: 201 };
  },
);

export const postCohortRun = handle(
  "[POST /lms/schools/:id/cohorts/:cohortId/runs]",
  async (req) => {
    const svc = await import("../services/lmsLearningCommerceService.js");
    const result = await svc.createCohortTrackRun(
      req.user.uid,
      req.params.id,
      req.params.cohortId,
      req.body || {},
    );
    return { ...result, status: 201 };
  },
);

export const postMilestone = handle(
  "[POST /lms/schools/:id/cohort-runs/:runId/milestones]",
  async (req) => {
    const svc = await import("../services/lmsLearningCommerceService.js");
    const result = await svc.createMilestone(
      req.user.uid,
      req.params.id,
      req.params.runId,
      req.body || {},
    );
    return { ...result, status: 201 };
  },
);

export const putTrackPricing = handle(
  "[PUT /lms/schools/:id/tracks/:trackId/pricing]",
  async (req) => {
    const svc = await import("../services/lmsLearningCommerceService.js");
    return svc.setTrackPricing(
      req.user.uid,
      req.params.id,
      req.params.trackId,
      req.body || {},
    );
  },
);

export const putLessonQuiz = handle(
  "[PUT /lms/schools/:id/lessons/:lessonId/quiz]",
  async (req) => {
    const svc = await import("../services/lmsLearningCommerceService.js");
    return svc.authorQuiz(
      req.user.uid,
      req.params.id,
      req.params.lessonId,
      req.body || {},
    );
  },
);

export const adminGetTrackOutline = handle(
  "[GET /lms/admin/tracks/:trackId/outline]",
  async (req) => {
    const svc = await import("../services/lmsAdminService.js");
    return svc.adminTrackAuthoringOutline(req.user.uid, req.params.trackId);
  },
);

export const adminDeleteUnusedTracks = handle(
  "[POST /lms/admin/tracks/bulk-delete-unused]",
  async (req) => {
    const svc = await import("../services/lmsAdminService.js");
    return svc.adminDeleteUnusedTracks(req.user.uid, req.body || {});
  },
);

export const adminCreateTrack = handle("[POST /lms/admin/tracks]", async (req) => {
  const svc = await import("../services/lmsAdminService.js");
  const result = await svc.adminCreateTrack(req.user.uid, req.body || {});
  return { ...result, status: 201 };
});

export const adminUpdateTrack = handle("[PUT /lms/admin/tracks/:trackId]", async (req) => {
  const svc = await import("../services/lmsAdminService.js");
  return svc.adminUpdateTrack(req.user.uid, req.params.trackId, req.body || {});
});

export const adminCreateModule = handle("[POST /lms/admin/modules]", async (req) => {
  const svc = await import("../services/lmsAdminService.js");
  const result = await svc.adminCreateModule(req.user.uid, req.body || {});
  return { ...result, status: 201 };
});

export const adminUpdateModule = handle(
  "[PUT /lms/admin/modules/:moduleId]",
  async (req) => {
    const svc = await import("../services/lmsAdminService.js");
    return svc.adminUpdateModule(req.user.uid, req.params.moduleId, req.body || {});
  },
);

export const adminDeleteModule = handle(
  "[DELETE /lms/admin/modules/:moduleId]",
  async (req) => {
    const svc = await import("../services/lmsAdminService.js");
    return svc.adminDeleteModule(req.user.uid, req.params.moduleId);
  },
);

export const adminCreateLesson = handle("[POST /lms/admin/lessons]", async (req) => {
  const svc = await import("../services/lmsAdminService.js");
  const result = await svc.adminCreateLesson(req.user.uid, req.body || {});
  return { ...result, status: 201 };
});

export const adminUpdateLesson = handle(
  "[PUT /lms/admin/lessons/:lessonId]",
  async (req) => {
    const svc = await import("../services/lmsAdminService.js");
    return svc.adminUpdateLesson(req.user.uid, req.params.lessonId, req.body || {});
  },
);

export const adminDeleteLesson = handle(
  "[DELETE /lms/admin/lessons/:lessonId]",
  async (req) => {
    const svc = await import("../services/lmsAdminService.js");
    return svc.adminDeleteLesson(req.user.uid, req.params.lessonId);
  },
);

export const adminSetRole = handle("[PATCH /lms/admin/users/:uid/role]", async (req) => {
  const svc = await import("../services/lmsAdminService.js");
  return svc.adminSetRole(req.user.uid, req.params.uid, req.body?.userRole);
});

export const adminSetRoleByEmail = handle(
  "[POST /lms/admin/users/role-by-email]",
  async (req) => {
    const svc = await import("../services/lmsAdminService.js");
    return svc.adminSetRoleByEmail(
      req.user.uid,
      req.body?.email,
      req.body?.userRole,
    );
  },
);

export const adminStats = handle("[GET /lms/admin/stats]", async (req) => {
  const svc = await import("../services/lmsAdminService.js");
  return svc.adminStats(req.user.uid);
});

export const adminMenteeProgress = handle(
  "[GET /lms/admin/mentees/:mentorId/progress]",
  async (req) => {
    const svc = await import("../services/lmsAdminService.js");
    return svc.adminMenteeProgress(req.params.mentorId, req.user.uid);
  },
);

export const adminTrackOverview = handle(
  "[GET /lms/admin/tracks/:trackId/overview]",
  async (req) => {
    const svc = await import("../services/lmsAdminService.js");
    return svc.adminTrackOverview(req.user.uid, req.params.trackId);
  },
);

export const adminTrackStudentDetail = handle(
  "[GET /lms/admin/tracks/:trackId/overview/students/:uid]",
  async (req) => {
    const svc = await import("../services/lmsAdminService.js");
    return svc.adminTrackStudentDetail(
      req.user.uid,
      req.params.trackId,
      req.params.uid,
    );
  },
);

export const postAssignment = handle("[POST /lms/assignments]", async (req) => {
  const svc = await import("../services/lmsAssignmentService.js");
  const result = await svc.createAssignment(profileFromReq(req), req.body || {});
  return { ...result, status: 201 };
});

export const getMyAssignments = handle("[GET /lms/assignments/me]", async (req) => {
  const svc = await import("../services/lmsAssignmentService.js");
  return svc.listMyAssignments(req.user.uid);
});

export const getAssignedOutbox = handle(
  "[GET /lms/assignments/assigned]",
  async (req) => {
    const svc = await import("../services/lmsAssignmentService.js");
    return svc.listAssignedByMe(req.user.uid);
  },
);

export const listSchools = handle("[GET /lms/schools]", async (req) => {
  const svc = await import("../services/lmsSchoolService.js");
  return svc.listSchools(req.user.uid);
});

export const listSchoolsCatalog = handle(
  "[GET /lms/schools/catalog]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    return svc.listSchoolsCatalog(req.user?.uid || null);
  },
);

export const createSchool = handle("[POST /lms/schools]", async (req) => {
  const svc = await import("../services/lmsSchoolService.js");
  const result = await svc.createSchool(req.user.uid, req.body || {});
  return { ...result, status: 201 };
});

export const patchSchoolAdmins = handle(
  "[PATCH /lms/schools/:id/admins]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    return svc.appointSchoolAdmins(req.user.uid, req.params.id, req.body || {});
  },
);

export const getSchoolDirectory = handle(
  "[GET /lms/me/school-directory]",
  async (req) => {
    const svc = await import("../services/lmsSchoolDirectory.js");
    const { q, schoolId, limit } = req.query || {};
    return { data: await svc.listSchoolDirectory(req.user.uid, { q, schoolId, limit }) };
  },
);

export const listSchoolMembers = handle(
  "[GET /lms/schools/:id/members]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    return svc.listSchoolMembers(req.user.uid, req.params.id);
  },
);

export const postSchoolJoinRequest = handle(
  "[POST /lms/schools/:id/join-requests]",
  async (req) => {
    const mem = await import("../services/lmsMembershipService.js");
    const result = await mem.applyToJoinSchool(
      req.user.uid,
      req.user.email,
      req.body?.displayName || req.user.displayName || "",
      req.params.id,
    );
    return { ...result, status: 201 };
  },
);

export const postSchoolMentor = handle(
  "[POST /lms/schools/:id/mentors]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    const result = await svc.registerSchoolMentor(
      req.user.uid,
      req.params.id,
      req.body || {},
    );
    return { ...result, status: 201 };
  },
);

export const postSchoolMentee = handle(
  "[POST /lms/schools/:id/mentees]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    const result = await svc.registerSchoolMentee(
      req.user.uid,
      req.params.id,
      req.body || {},
    );
    return { ...result, status: 201 };
  },
);

export const patchSchoolMemberRole = handle(
  "[PATCH /lms/schools/:id/members/:uid/role]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    return svc.patchSchoolMemberRole(
      req.user.uid,
      req.params.id,
      req.params.uid,
      req.body || {},
    );
  },
);

export const patchSchoolMemberStatus = handle(
  "[PATCH /lms/schools/:id/members/:uid/status]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    return svc.setSchoolMemberStatus(
      req.user.uid,
      req.params.id,
      req.params.uid,
      req.body || {},
    );
  },
);

export const getJoinInvite = handle("[GET /lms/join/:token]", async (req) => {
  const svc = await import("../services/lmsMembershipService.js");
  return svc.peekInviteByToken(req.params.token);
});

export const postJoinInvite = handle("[POST /lms/join/:token]", async (req) => {
  const svc = await import("../services/lmsMembershipService.js");
  return svc.claimInviteByToken(
    req.user.uid,
    req.user.email,
    req.params.token,
  );
});

export const patchSchoolBranding = handle(
  "[PATCH /lms/schools/:id]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    return svc.updateSchoolBranding(req.user.uid, req.params.id, req.body || {});
  },
);

export const postSchoolRoster = handle(
  "[POST /lms/schools/:id/roster]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    return svc.importSchoolRoster(req.user.uid, req.params.id, req.body || {});
  },
);

export const getSchoolDashboard = handle(
  "[GET /lms/schools/:id/dashboard]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    return svc.schoolDashboard(req.user.uid, req.params.id);
  },
);

export const listClassRosterOptions = handle(
  "[GET /lms/schools/:id/class-roster-options]",
  async (req) => {
    const svc = await import("../services/lmsClassService.js");
    return svc.listClassRosterOptions(req.user.uid, req.params.id);
  },
);

export const listSchoolClasses = handle(
  "[GET /lms/schools/:id/classes]",
  async (req) => {
    const svc = await import("../services/lmsClassService.js");
    return svc.listSchoolClasses(req.user.uid, req.params.id);
  },
);

export const createSchoolClass = handle(
  "[POST /lms/schools/:id/classes]",
  async (req) => {
    const svc = await import("../services/lmsClassService.js");
    return svc.createSchoolClass(req.user.uid, req.params.id, req.body || {});
  },
);

export const getSchoolClass = handle(
  "[GET /lms/schools/:id/classes/:classId]",
  async (req) => {
    const svc = await import("../services/lmsClassService.js");
    return svc.getSchoolClass(req.user.uid, req.params.id, req.params.classId);
  },
);

export const patchSchoolClass = handle(
  "[PATCH /lms/schools/:id/classes/:classId]",
  async (req) => {
    const svc = await import("../services/lmsClassService.js");
    return svc.patchSchoolClass(
      req.user.uid,
      req.params.id,
      req.params.classId,
      req.body || {},
    );
  },
);

export const addSchoolClassLearner = handle(
  "[POST /lms/schools/:id/classes/:classId/learners]",
  async (req) => {
    const svc = await import("../services/lmsClassService.js");
    return svc.addSchoolClassLearner(
      req.user.uid,
      req.params.id,
      req.params.classId,
      req.body || {},
    );
  },
);

export const patchSchoolClassLearner = handle(
  "[PATCH /lms/schools/:id/classes/:classId/learners/:uid]",
  async (req) => {
    const svc = await import("../services/lmsClassService.js");
    return svc.patchSchoolClassLearner(
      req.user.uid,
      req.params.id,
      req.params.classId,
      req.params.uid,
      req.body || {},
    );
  },
);

export const getSchoolClassRegister = handle(
  "[GET /lms/schools/:id/classes/:classId/register]",
  async (req) => {
    const svc = await import("../services/lmsClassService.js");
    return svc.getSchoolClassRegister(
      req.user.uid,
      req.params.id,
      req.params.classId,
      req.query.day,
    );
  },
);

export const putSchoolClassRegister = handle(
  "[PUT /lms/schools/:id/classes/:classId/register]",
  async (req) => {
    const svc = await import("../services/lmsClassService.js");
    return svc.putSchoolClassRegister(
      req.user.uid,
      req.params.id,
      req.params.classId,
      req.body || {},
    );
  },
);

export const putSchoolTrackMentors = handle(
  "[PUT /lms/schools/:id/tracks/:trackId/mentors]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    return svc.setSchoolTrackMentors(
      req.user.uid,
      req.params.id,
      req.params.trackId,
      req.body || {},
    );
  },
);

export const postSchoolApplication = handle(
  "[POST /lms/schools/:id/applications]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    const result = await svc.applyToSchoolAsMentor(
      req.user.uid,
      req.params.id,
      req.body || {},
    );
    return { ...result, status: 201 };
  },
);

export const listSchoolApplications = handle(
  "[GET /lms/schools/:id/applications]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    return svc.listSchoolApplications(req.user.uid, req.params.id, req.query || {});
  },
);

export const patchSchoolApplication = handle(
  "[PATCH /lms/schools/:id/applications/:appId]",
  async (req) => {
    const svc = await import("../services/lmsSchoolService.js");
    return svc.decideSchoolApplication(
      req.user.uid,
      req.params.id,
      req.params.appId,
      req.body || {},
    );
  },
);

export const adminForceSeed = handle("[POST /lms/admin/seed]", async () => {
  const { seedLmsCatalog } = await import("../services/lmsSeed.js");
  const result = await seedLmsCatalog({ force: true });
  return { source: result.engine, data: result };
});

export const adminPurgeCatalog = handle(
  "[POST /lms/admin/purge-catalog]",
  async () => {
    const { purgeLmsCatalog } = await import("../services/lmsSeed.js");
    const result = await purgeLmsCatalog();
    return { source: result.engine, data: result };
  },
);

/** Public hub events — shared by web and Android. Optional auth marks reservedByMe. */
export async function getPublicHubEvents(req, res) {
  try {
    const svc = await import("../services/lmsHubEventService.js");
    const raw = String(req.query.filter || "upcoming").toLowerCase();
    const filter =
      raw === "past" || raw === "all" || raw === "upcoming" ? raw : "upcoming";
    const result = await svc.listPublicHubEvents({
      filter,
      uid: req.user?.uid || null,
    });
    return lmsOk(res, { events: result.events }, result.source);
  } catch (err) {
    console.error("[GET /lms/events/public]", err);
    return lmsErr(res, "Failed to load events", 500, getPrimaryEngine() || "sqlite");
  }
}

export async function getPublicHubEvent(req, res) {
  try {
    const svc = await import("../services/lmsHubEventService.js");
    const event = await svc.getHubEvent(req.params.eventId);
    if (!event || !(await svc.canViewHubEvent(event, req.user?.uid || null))) {
      return lmsErr(res, "Event not found", 404, getPrimaryEngine() || "sqlite");
    }
    return lmsOk(res, { event }, getPrimaryEngine() || "sqlite");
  } catch (err) {
    console.error("[GET /lms/events/public/:eventId]", err);
    return lmsErr(res, "Failed to load event", 500, getPrimaryEngine() || "sqlite");
  }
}

export async function postHubEvent(req, res) {
  try {
    const svc = await import("../services/lmsHubEventService.js");
    const event = await svc.createHubEvent(
      {
        uid: req.user.uid,
        email: req.user.email,
        displayName: req.user.displayName,
      },
      req.body || {},
    );
    return lmsOk(res, { event }, event ? getPrimaryEngine() || "sqlite" : "sqlite", 201);
  } catch (err) {
    console.error("[POST /lms/events]", err.message);
    return lmsErr(
      res,
      err.message || "Create failed",
      err.status || 500,
      getPrimaryEngine() || "sqlite",
    );
  }
}

export async function patchHubLiveStatus(req, res) {
  try {
    const svc = await import("../services/lmsHubEventService.js");
    const event = await svc.updateHubLiveStatus(req.params.eventId, req.body || {}, req.user.uid);
    return lmsOk(res, { event }, getPrimaryEngine() || "sqlite");
  } catch (err) {
    console.error("[PATCH /lms/events/:eventId/live-status]", err.message);
    return lmsErr(
      res,
      err.message || "Live status update failed",
      err.status || 500,
      getPrimaryEngine() || "sqlite",
    );
  }
}



export async function getYouTubeLiveTelemetry(req, res) {
  try {
    const svc = await import("../services/lmsYouTubeOAuthService.js");
    const data = await svc.getYouTubeLiveTelemetry(
      { uid: req.user.uid, email: req.user.email, displayName: req.user.displayName },
      req.params.eventId,
    );
    return lmsOk(res, data, getPrimaryEngine() || "sqlite");
  } catch (err) {
    console.error("[GET /lms/youtube/live/:eventId/telemetry]", err.message);
    return lmsErr(res, err.message || "Live telemetry failed", err.status || 500, getPrimaryEngine() || "sqlite");
  }
}

export async function postLiveAttendance(req, res) {
  try {
    const svc = await import("../services/lmsLiveAttendanceService.js");
    const result = await svc.recordLiveAttendance(req.params.eventId, req.user.uid, req.body || {});
    return lmsOk(res, result, getPrimaryEngine() || "sqlite");
  } catch (err) {
    console.error("[POST /lms/events/:eventId/attendance]", err.message);
    return lmsErr(res, err.message || "Attendance update failed", err.status || 500, getPrimaryEngine() || "sqlite");
  }
}

export async function getLiveAudienceState(req, res) {
  try {
    const svc = await import("../services/lmsLiveAttendanceService.js");
    const result = await svc.getLiveAudienceState(req.params.eventId, req.user.uid);
    return lmsOk(res, result, getPrimaryEngine() || "sqlite");
  } catch (err) {
    console.error("[GET /lms/events/:eventId/live-state]", err.message);
    return lmsErr(res, err.message || "Live state failed", err.status || 500, getPrimaryEngine() || "sqlite");
  }
}

export async function getLiveChatHistory(req, res) {
  try {
    const svc = await import("../services/lmsLiveAttendanceService.js");
    const result = await svc.getLiveChatHistory(req.params.eventId, req.user.uid, {
      before: req.query.before || null,
      limit: req.query.limit || 50,
    });
    return lmsOk(res, result, getPrimaryEngine() || "sqlite");
  } catch (err) {
    console.error("[GET /lms/events/:eventId/chat]", err.message);
    return lmsErr(res, err.message || "Live chat history unavailable",
      err.status || 500, getPrimaryEngine() || "sqlite");
  }
}

export async function postLiveChatMessage(req, res) {
  try {
    const svc = await import("../services/lmsLiveAttendanceService.js");
    const result = await svc.postLiveChatMessage(req.params.eventId, req.user.uid, req.body || {});
    return lmsOk(res, result, getPrimaryEngine() || "sqlite", 201);
  } catch (err) {
    console.error("[POST /lms/events/:eventId/chat]", err.message);
    return lmsErr(res, err.message || "Live chat failed", err.status || 500, getPrimaryEngine() || "sqlite");
  }
}

export async function getLiveAttendanceSummary(req, res) {
  try {
    const svc = await import("../services/lmsLiveAttendanceService.js");
    const result = await svc.getLiveAttendanceSummary(req.params.eventId, req.user.uid);
    return lmsOk(res, result, result.source);
  } catch (err) {
    console.error("[GET /lms/events/:eventId/attendance]", err.message);
    return lmsErr(res, err.message || "Attendance summary failed", err.status || 500, getPrimaryEngine() || "sqlite");
  }
}

export async function deleteHubEvent(req, res) {
  try {
    const svc = await import("../services/lmsHubEventService.js");
    const result = await svc.deleteHubEvent(req.params.eventId, req.user.uid);
    return lmsOk(res, result, result.source);
  } catch (err) {
    console.error("[DELETE /lms/events/:eventId]", err.message);
    return lmsErr(
      res,
      err.message || "Delete failed",
      err.status || 500,
      getPrimaryEngine() || "sqlite",
    );
  }
}

/** L8 — public event seat reservations (site + Android-aligned eventIds). */
export async function getEventReservationCounts(req, res) {
  try {
    const svc = await import("../services/lmsEventReservationService.js");
    const result = await svc.getReservationCounts();
    return lmsOk(res, { counts: result.counts }, result.source);
  } catch (err) {
    console.error("[GET /lms/events/reservation-counts]", err);
    return lmsErr(res, "Failed to load reservation counts", 500, getPrimaryEngine() || "sqlite");
  }
}

export async function postEventReserve(req, res) {
  try {
    const svc = await import("../services/lmsEventReservationService.js");
    const result = await svc.reserveEventSeat(
      req.params.eventId,
      req.body || {},
      req.user || null,
    );
    return lmsOk(res, result, result.source, 201);
  } catch (err) {
    console.error("[POST /lms/events/:eventId/reserve]", err.message);
    return lmsErr(
      res,
      err.message || "Reservation failed",
      err.status || 500,
      getPrimaryEngine() || "sqlite",
      err.code ? { code: err.code } : null,
    );
  }
}

/** Authenticated events catalogue — still deferred beyond reservations. */
export function eventsTodo(_req, res) {
  return res.status(501).json({
    ok: false,
    source: getPrimaryEngine() || "sqlite",
    data: {
      decision: "defer",
      reason:
        "Events/reservations deferred. Use school dashboard + catalog until then.",
    },
    error: "Events API deferred (L8 decision: defer)",
  });
}
