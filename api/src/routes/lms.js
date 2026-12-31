import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { authenticateUser } from "../middleware/auth.js";
import { optionalAuthenticate } from "../middleware/optionalAuth.js";
import { requireRoles } from "../middleware/lmsRoles.js";
import * as lmsController from "../controllers/lmsController.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const tmpDir = path.join(
  process.env.UPLOAD_DIR || path.join(ROOT, "uploads"),
  "_tmp",
);
fs.mkdirSync(tmpDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, tmpDir),
    filename: (_req, file, cb) => {
      const safe = `${Date.now()}-${file.originalname.replace(/[^\w.\-]+/g, "_")}`;
      cb(null, safe);
    },
  }),
  limits: { fileSize: 500 * 1024 * 1024 },
});

const router = express.Router();

router.get("/me", authenticateUser, lmsController.getLmsMe);
router.get("/assistant", authenticateUser, lmsController.getAssistant);
router.get("/assistant/history", authenticateUser, lmsController.getAssistantHistory);
router.post("/assistant/chat", authenticateUser, lmsController.postAssistantChat);
router.patch(
  "/assistant/settings",
  authenticateUser,
  requireRoles("SuperAdmin"),
  lmsController.patchAssistantSettings,
);
router.patch("/me/profile", authenticateUser, lmsController.patchLmsMeProfile);
router.get("/me/materials", authenticateUser, lmsController.getMyUploadedMaterials);
router.get("/me/school-directory", authenticateUser, lmsController.getSchoolDirectory);
router.get("/users/:uid/materials", authenticateUser, lmsController.getUserUploadedMaterials);
router.patch(
  "/me/active-school",
  authenticateUser,
  lmsController.patchActiveSchool,
);
router.get("/health", lmsController.getLmsHealth);

router.get("/youtube/oauth/callback", lmsController.getYouTubeOAuthCallback);
router.post(
  "/youtube/connect-url",
  authenticateUser,
  requireRoles("SchoolAdmin"),
  lmsController.postYouTubeConnectUrl,
);
router.get(
  "/youtube/connection",
  authenticateUser,
  requireRoles("SchoolAdmin"),
  lmsController.getYouTubeConnection,
);
router.post(
  "/youtube/live",
  authenticateUser,
  requireRoles("Mentor", "SchoolAdmin"),
  lmsController.postYouTubeLive,
);
router.get(
  "/youtube/live/:eventId/telemetry",
  authenticateUser,
  requireRoles("Mentor", "SchoolAdmin", "Admin", "SuperAdmin"),
  lmsController.getYouTubeLiveTelemetry,
);

router.post(
  "/stories/:storyId/view",
  authenticateUser,
  lmsController.postStoryView,
);
router.get(
  "/stories/:storyId/viewers",
  authenticateUser,
  lmsController.getStoryViewers,
);

// Android sideload APK — public so logged-out installs can update before login.
router.get("/app/android", lmsController.getAndroidAppRelease);
router.post(
  "/app/android/download-url",
  authenticateUser,
  lmsController.postAndroidAppDownloadUrl,
);
// Signed query (no Bearer) — browser native download progress
router.get("/app/android/file", lmsController.downloadAndroidAppFile);
router.get("/app/android/download", lmsController.downloadAndroidApp);
router.get("/join/:token", lmsController.getJoinInvite);
router.post("/join/:token", authenticateUser, lmsController.postJoinInvite);

router.get("/tracks", optionalAuthenticate, lmsController.listTracks);
router.get("/tracks/:trackId", optionalAuthenticate, lmsController.getTrack);
router.get("/tracks/:trackId/lessons", authenticateUser, lmsController.getTrackOutline);
router.get("/tracks/:trackId/ide", authenticateUser, lmsController.getTrackIdeConfig);
router.post(
  "/tracks/:trackId/ide/run",
  authenticateUser,
  lmsController.runTrackIde,
);
router.post(
  "/tracks/:trackId/like",
  authenticateUser,
  lmsController.likeTrack,
);
router.get("/modules/:moduleId", authenticateUser, lmsController.getModule);
router.get("/lessons/:lessonId", authenticateUser, lmsController.getLesson);
router.post(
  "/lessons/:lessonId/run",
  authenticateUser,
  lmsController.runLessonLab,
);
router.post(
  "/lessons/:lessonId/quiz",
  authenticateUser,
  lmsController.submitQuiz,
);

router.post("/enrollments", authenticateUser, lmsController.postEnrollment);
router.get("/enrollments/me", authenticateUser, lmsController.getMyEnrollments);
router.delete(
  "/enrollments/:trackId",
  authenticateUser,
  lmsController.deleteEnrollment,
);

router.patch(
  "/progress/:lessonId",
  authenticateUser,
  lmsController.patchProgress,
);
router.get("/progress/me", authenticateUser, lmsController.getProgressMe);
router.post("/progress/sync", authenticateUser, lmsController.postProgressSync);

router.post("/checkout", authenticateUser, lmsController.postCheckout);
router.get("/purchases/me", authenticateUser, lmsController.getMyPurchases);

router.post(
  "/media/upload",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  upload.single("file"),
  lmsController.uploadMedia,
);
router.post(
  "/media/upload-url",
  authenticateUser,
  lmsController.postMediaUploadUrl,
);
router.get("/media/blob", lmsController.mediaBlob);
router.put("/media/blob", lmsController.mediaBlob);
router.get("/media/:mediaId", authenticateUser, lmsController.getMedia);
router.get(
  "/media/:mediaId/url",
  authenticateUser,
  lmsController.getMediaPlaybackUrl,
);
router.post(
  "/media/:mediaId/finalize",
  authenticateUser,
  lmsController.postMediaFinalize,
);
router.get("/media/:mediaId/play", lmsController.playMedia);

router.post("/submissions", authenticateUser, lmsController.postSubmission);
router.get("/submissions/me", authenticateUser, lmsController.getMySubmissions);
router.get(
  "/submissions/queue",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.getSubmissionQueue,
);
router.patch(
  "/submissions/:id/mark",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.markSubmission,
);

router.get(
  "/certificates/verify/:uid/:trackId",
  lmsController.verifyCertificate,
);
router.get(
  "/certificates/me",
  authenticateUser,
  lmsController.getCertificatesMe,
);
router.get(
  "/certificates/:trackId/download",
  authenticateUser,
  lmsController.downloadMyCertificate,
);
router.get(
  "/schools/:id/certificate-exceptions",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.listCertificateExceptions,
);
router.put(
  "/schools/:id/certificate-exceptions",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.putCertificateException,
);

router.post(
  "/assignments",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.postAssignment,
);
router.get("/assignments/me", authenticateUser, lmsController.getMyAssignments);
router.get(
  "/assignments/assigned",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.getAssignedOutbox,
);

router.get(
  "/schools/catalog",
  (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  },
  optionalAuthenticate,
  lmsController.listSchoolsCatalog,
);
router.get(
  "/schools",
  authenticateUser,
  requireRoles("Admin"),
  lmsController.listSchools,
);
router.post(
  "/schools",
  authenticateUser,
  requireRoles("Admin"),
  lmsController.createSchool,
);
router.patch(
  "/schools/:id/admins",
  authenticateUser,
  requireRoles("Admin"),
  lmsController.patchSchoolAdmins,
);
router.post(
  "/schools/:id/join-requests",
  authenticateUser,
  lmsController.postSchoolJoinRequest,
);
router.get(
  "/schools/:id/members",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.listSchoolMembers,
);
router.post(
  "/schools/:id/mentors",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.postSchoolMentor,
);
router.post(
  "/schools/:id/mentees",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.postSchoolMentee,
);
router.patch(
  "/schools/:id/members/:uid/role",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.patchSchoolMemberRole,
);
router.patch(
  "/schools/:id/members/:uid/status",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.patchSchoolMemberStatus,
);
router.patch(
  "/schools/:id",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.patchSchoolBranding,
);
router.post(
  "/schools/:id/roster",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.postSchoolRoster,
);
router.get(
  "/schools/:id/dashboard",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.getSchoolDashboard,
);
router.get(
  "/schools/:id/class-roster-options",
  authenticateUser,
  lmsController.listClassRosterOptions,
);
router.get(
  "/schools/:id/classes",
  authenticateUser,
  lmsController.listSchoolClasses,
);
router.post(
  "/schools/:id/classes",
  authenticateUser,
  lmsController.createSchoolClass,
);
router.get(
  "/schools/:id/classes/:classId",
  authenticateUser,
  lmsController.getSchoolClass,
);
router.patch(
  "/schools/:id/classes/:classId",
  authenticateUser,
  lmsController.patchSchoolClass,
);
router.post(
  "/schools/:id/classes/:classId/learners",
  authenticateUser,
  lmsController.addSchoolClassLearner,
);
router.patch(
  "/schools/:id/classes/:classId/learners/:uid",
  authenticateUser,
  lmsController.patchSchoolClassLearner,
);
router.get(
  "/schools/:id/classes/:classId/register",
  authenticateUser,
  lmsController.getSchoolClassRegister,
);
router.put(
  "/schools/:id/classes/:classId/register",
  authenticateUser,
  lmsController.putSchoolClassRegister,
);
router.put(
  "/schools/:id/tracks/:trackId/mentors",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.putSchoolTrackMentors,
);
router.post(
  "/schools/:id/applications",
  authenticateUser,
  lmsController.postSchoolApplication,
);
router.get(
  "/schools/:id/applications",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.listSchoolApplications,
);
router.patch(
  "/schools/:id/applications/:appId",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.patchSchoolApplication,
);
router.get(
  "/schools/:id/money",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin"),
  lmsController.getSchoolMoney,
);
router.get(
  "/schools/:id/tutor-payouts",
  authenticateUser,
  requireRoles("SchoolAdmin", "Admin", "Mentor"),
  lmsController.getSchoolTutorPayouts,
);
router.get(
  "/schools/:id/cohorts",
  authenticateUser,
  requireRoles("Mentor", "SchoolAdmin", "Admin"),
  lmsController.listCohorts,
);
router.post(
  "/schools/:id/cohorts",
  authenticateUser,
  requireRoles("Mentor", "SchoolAdmin", "Admin"),
  lmsController.postCohort,
);
router.post(
  "/schools/:id/cohorts/:cohortId/members",
  authenticateUser,
  requireRoles("Mentor", "SchoolAdmin", "Admin"),
  lmsController.postCohortMember,
);
router.post(
  "/schools/:id/cohorts/:cohortId/runs",
  authenticateUser,
  requireRoles("Mentor", "SchoolAdmin", "Admin"),
  lmsController.postCohortRun,
);
router.post(
  "/schools/:id/cohort-runs/:runId/milestones",
  authenticateUser,
  requireRoles("Mentor", "SchoolAdmin", "Admin"),
  lmsController.postMilestone,
);
router.put(
  "/schools/:id/tracks/:trackId/pricing",
  authenticateUser,
  requireRoles("Mentor", "SchoolAdmin", "Admin"),
  lmsController.putTrackPricing,
);
router.put(
  "/schools/:id/lessons/:lessonId/quiz",
  authenticateUser,
  requireRoles("Mentor", "SchoolAdmin", "Admin"),
  lmsController.putLessonQuiz,
);
router.post(
  "/admin/tracks/bulk-delete-unused",
  authenticateUser,
  requireRoles("Admin", "SchoolAdmin"),
  lmsController.adminDeleteUnusedTracks,
);
router.get(
  "/admin/tracks/:trackId/outline",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.adminGetTrackOutline,
);
router.post(
  "/admin/tracks",
  authenticateUser,
  requireRoles("Admin", "SchoolAdmin"),
  lmsController.adminCreateTrack,
);
router.put(
  "/admin/tracks/:trackId",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.adminUpdateTrack,
);
router.post(
  "/admin/modules",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.adminCreateModule,
);
router.put(
  "/admin/modules/:moduleId",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.adminUpdateModule,
);
router.delete(
  "/admin/modules/:moduleId",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.adminDeleteModule,
);
router.post(
  "/admin/lessons",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.adminCreateLesson,
);
router.put(
  "/admin/lessons/:lessonId",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.adminUpdateLesson,
);
router.delete(
  "/admin/lessons/:lessonId",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.adminDeleteLesson,
);
router.patch(
  "/admin/users/:uid/role",
  authenticateUser,
  requireRoles("Admin"),
  lmsController.adminSetRole,
);
router.post(
  "/admin/users/role-by-email",
  authenticateUser,
  requireRoles("Admin"),
  lmsController.adminSetRoleByEmail,
);
router.get(
  "/admin/stats",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.adminStats,
);
router.get(
  "/admin/mentees/:mentorId/progress",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.adminMenteeProgress,
);
router.get(
  "/admin/tracks/:trackId/overview",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.adminTrackOverview,
);
router.get(
  "/admin/tracks/:trackId/overview/students/:uid",
  authenticateUser,
  requireRoles("Mentor", "Admin", "SchoolAdmin"),
  lmsController.adminTrackStudentDetail,
);
router.post(
  "/admin/seed",
  authenticateUser,
  requireRoles("Admin"),
  lmsController.adminForceSeed,
);
router.post(
  "/admin/purge-catalog",
  authenticateUser,
  requireRoles("Admin"),
  lmsController.adminPurgeCatalog,
);
router.post(
  "/admin/media/reap",
  authenticateUser,
  requireRoles("Admin"),
  lmsController.postMediaReap,
);

// Hub events — public catalogue + reservations (web + Android)
router.get(
  "/events/public",
  optionalAuthenticate,
  lmsController.getPublicHubEvents,
);
router.get(
  "/events/public/:eventId",
  optionalAuthenticate,
  lmsController.getPublicHubEvent,
);
router.post(
  "/events",
  authenticateUser,
  lmsController.postHubEvent,
);
router.delete(
  "/events/:eventId",
  authenticateUser,
  lmsController.deleteHubEvent,
);
router.patch(
  "/events/:eventId/live-status",
  authenticateUser,
  lmsController.patchHubLiveStatus,
);
router.post(
  "/events/:eventId/attendance",
  authenticateUser,
  lmsController.postLiveAttendance,
);
router.get("/events/:eventId/live-state", authenticateUser, lmsController.getLiveAudienceState);
router.get("/events/:eventId/chat", authenticateUser, lmsController.getLiveChatHistory);
router.post("/events/:eventId/chat", authenticateUser, lmsController.postLiveChatMessage);
router.get(
  "/events/:eventId/attendance",
  authenticateUser,
  lmsController.getLiveAttendanceSummary,
);
router.get("/events/reservation-counts", lmsController.getEventReservationCounts);
router.post(
  "/events/:eventId/reserve",
  optionalAuthenticate,
  lmsController.postEventReserve,
);

// Legacy authenticated aliases. Reuse the same viewer-scoped Hub handlers
// as /events/public: an older client must never get broader event access
// or a different school-enrollment boundary. Keep these after the specific
// /events/:eventId/... routes so they cannot shadow attendance/chat handlers.
router.get("/events", authenticateUser, lmsController.getPublicHubEvents);
router.get("/events/:eventId", authenticateUser, lmsController.getPublicHubEvent);

export default router;
