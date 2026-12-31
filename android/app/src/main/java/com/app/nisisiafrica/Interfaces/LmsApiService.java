package com.app.nisisiafrica.Interfaces;

import com.app.nisisiafrica.data.Model.LmsModels;

import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.DELETE;
import retrofit2.http.GET;
import retrofit2.http.Header;
import retrofit2.http.PATCH;
import retrofit2.http.POST;
import retrofit2.http.PUT;
import retrofit2.http.Path;
import retrofit2.http.Query;
import retrofit2.http.Streaming;
import okhttp3.ResponseBody;

/**
 * LMS endpoints on the same host as notifications
 * ({@code https://api.nelsen-savannah.co.ke/}).
 */
public interface LmsApiService {

    /** Mentor-only course group chat endpoints. */
    @GET("chat/courses/mine")
    Call<com.google.gson.JsonObject> mentorChatCourses(@Header("Authorization") String bearer);

    /** School announcements are scoped to active school membership. */
    @GET("chat/schools/announcements")
    Call<com.google.gson.JsonObject> mySchoolAnnouncements(@Header("Authorization") String bearer);

    @POST("chat/school/{schoolId}/announcements")
    Call<com.google.gson.JsonObject> openSchoolAnnouncements(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId,
            @Body com.google.gson.JsonObject body);

    @POST("chat/course/{trackId}/groups")
    Call<com.google.gson.JsonObject> createCourseGroupChat(
            @Header("Authorization") String bearer,
            @Path("trackId") String trackId,
            @Body com.google.gson.JsonObject body);


    @GET("lms/me")
    Call<LmsModels.MeEnvelope> me(@Header("Authorization") String bearer);

    @GET("lms/schools/{schoolId}/dashboard")
    Call<LmsModels.MapEnvelope> schoolDashboard(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId);

    @GET("lms/schools/{schoolId}/classes")
    Call<LmsModels.MapEnvelope> schoolClasses(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId);

    @POST("lms/schools/{schoolId}/classes")
    Call<LmsModels.MapEnvelope> createSchoolClass(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId,
            @Body java.util.Map<String, Object> body);

    @GET("lms/schools/{schoolId}/class-roster-options")
    Call<LmsModels.MapEnvelope> classRosterOptions(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId);

    @GET("lms/schools/{schoolId}/classes/{classId}")
    Call<LmsModels.MapEnvelope> schoolClass(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId,
            @Path("classId") String classId);

    @POST("lms/schools/{schoolId}/classes/{classId}/learners")
    Call<LmsModels.MapEnvelope> addSchoolClassLearner(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId,
            @Path("classId") String classId,
            @Body java.util.Map<String, Object> body);

    @GET("lms/schools/{schoolId}/classes/{classId}/register")
    Call<LmsModels.MapEnvelope> schoolClassRegister(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId,
            @Path("classId") String classId,
            @Query("day") String day);

    @PUT("lms/schools/{schoolId}/classes/{classId}/register")
    Call<LmsModels.MapEnvelope> putSchoolClassRegister(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId,
            @Path("classId") String classId,
            @Body java.util.Map<String, Object> body);

    @PATCH("lms/me/profile")
    Call<LmsModels.MeEnvelope> updateMyProfile(
            @Header("Authorization") String bearer,
            @Body LmsModels.ProfileUpdateBody body);

    @GET("lms/users/{uid}/materials")
    Call<LmsModels.UploadedMaterialsEnvelope> userMaterials(
            @Header("Authorization") String bearer,
            @Path("uid") String uid);

    @POST("lms/stories/{storyId}/view")
    Call<LmsModels.MapEnvelope> recordStoryView(
            @Header("Authorization") String bearer,
            @Path("storyId") String storyId);

    @GET("lms/stories/{storyId}/viewers")
    Call<LmsModels.StoryViewersEnvelope> storyViewers(
            @Header("Authorization") String bearer,
            @Path("storyId") String storyId);

    @GET("lms/tracks")
    Call<LmsModels.TracksEnvelope> tracks(
            @Header("Authorization") String bearer,
            @Query("schoolId") String schoolId);

    @GET("lms/schools/catalog")
    Call<LmsModels.SchoolsEnvelope> schoolsCatalog(@Header("Authorization") String bearer);

    @POST("lms/schools/{schoolId}/applications")
    Call<LmsModels.SchoolApplicationEnvelope> applyToSchool(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId,
            @Body LmsModels.MentorApplyBody body);

    @POST("lms/schools/{schoolId}/join-requests")
    Call<LmsModels.MapEnvelope> applyToJoinSchool(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId,
            @Body LmsModels.JoinSchoolBody body);

    @GET("lms/tracks/{trackId}")
    Call<LmsModels.TrackDetailEnvelope> track(
            @Header("Authorization") String bearer,
            @Path("trackId") String trackId);

    @GET("lms/modules/{moduleId}")
    Call<LmsModels.ModuleDetailEnvelope> module(
            @Header("Authorization") String bearer,
            @Path("moduleId") String moduleId);

    @GET("lms/lessons/{lessonId}")
    Call<LmsModels.LessonDetailEnvelope> lesson(
            @Header("Authorization") String bearer,
            @Path("lessonId") String lessonId);

    @POST("lms/media/upload-url")
    Call<LmsModels.MapEnvelope> createMediaUploadUrl(
            @Header("Authorization") String bearer,
            @Body java.util.Map<String, Object> body);

    @POST("lms/media/{mediaId}/finalize")
    Call<LmsModels.MapEnvelope> finalizeMediaUpload(
            @Header("Authorization") String bearer,
            @Path("mediaId") String mediaId,
            @Body java.util.Map<String, Object> body);

    @GET("lms/media/{mediaId}/url")
    Call<LmsModels.MediaPlaybackEnvelope> mediaPlaybackUrl(
            @Header("Authorization") String bearer,
            @Path("mediaId") String mediaId);

    @GET("lms/tracks/{trackId}/ide")
    Call<LmsModels.IdeConfigEnvelope> trackIdeConfig(@Header("Authorization") String bearer, @Path("trackId") String trackId);

    @POST("lms/tracks/{trackId}/ide/run")
    Call<LmsModels.IdeRunEnvelope> runTrackIde(@Header("Authorization") String bearer, @Path("trackId") String trackId, @Body LmsModels.IdeRunBody body);

    @POST("lms/tracks/{trackId}/like")
    Call<LmsModels.MapEnvelope> likeTrack(
            @Header("Authorization") String bearer,
            @Path("trackId") String trackId);

    @POST("lms/enrollments")
    Call<LmsModels.EnrollmentEnvelope> enroll(
            @Header("Authorization") String bearer,
            @Body LmsModels.EnrollBody body);

    @POST("lms/checkout")
    Call<LmsModels.CheckoutEnvelope> checkout(
            @Header("Authorization") String bearer,
            @Body LmsModels.CheckoutBody body);

    @POST("lms/payments/{purchaseId}/verify")
    Call<LmsModels.CheckoutEnvelope> verifyPayment(
            @Header("Authorization") String bearer,
            @Path("purchaseId") String purchaseId);

    @GET("lms/schools/{schoolId}/money")
    Call<com.google.gson.JsonObject> schoolMoney(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId);

    @GET("lms/purchases/me")
    Call<LmsModels.PurchasesEnvelope> myPurchases(
            @Header("Authorization") String bearer);

    @GET("lms/enrollments/me")
    Call<LmsModels.EnrollmentListEnvelope> myEnrollments(@Header("Authorization") String bearer);

    @GET("lms/me/school-directory")
    Call<LmsModels.SchoolDirectoryEnvelope> schoolDirectory(
            @Header("Authorization") String bearer,
            @Query("limit") int limit);

    @DELETE("lms/enrollments/{trackId}")
    Call<Void> unenroll(
            @Header("Authorization") String bearer,
            @Path("trackId") String trackId);

    @PATCH("lms/progress/{lessonId}")
    Call<LmsModels.ProgressEnvelope> patchProgress(
            @Header("Authorization") String bearer,
            @Path("lessonId") String lessonId,
            @Body LmsModels.ProgressBody body);

    @POST("lms/progress/sync")
    Call<LmsModels.ProgressSyncEnvelope> syncProgress(
            @Header("Authorization") String bearer,
            @Header("Idempotency-Key") String idempotencyKey,
            @Body LmsModels.ProgressSyncBody body);

    @GET("lms/progress/me")
    Call<LmsModels.ProgressMapEnvelope> myProgress(
            @Header("Authorization") String bearer,
            @Query("trackId") String trackId);

    @POST("lms/lessons/{lessonId}/quiz")
    Call<LmsModels.QuizEnvelope> submitQuiz(
            @Header("Authorization") String bearer,
            @Path("lessonId") String lessonId,
            @Body LmsModels.QuizBody body);

    @POST("lms/submissions")
    Call<LmsModels.SubmissionEnvelope> submitAssignment(
            @Header("Authorization") String bearer,
            @Body LmsModels.SubmissionBody body);

    @GET("lms/submissions/me")
    Call<LmsModels.SubmissionListEnvelope> mySubmissions(
            @Header("Authorization") String bearer,
            @Query("trackId") String trackId);

    @GET("lms/certificates/me")
    Call<LmsModels.CertificatesEnvelope> myCertificates(
            @Header("Authorization") String bearer);

    @Streaming
    @GET("lms/certificates/{trackId}/download")
    Call<ResponseBody> downloadCertificate(
            @Header("Authorization") String bearer,
            @Path("trackId") String trackId);

    @GET("lms/schools/{schoolId}/certificate-exceptions")
    Call<LmsModels.MapEnvelope> certificateExceptions(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId,
            @Query("trackId") String trackId);

    @PUT("lms/schools/{schoolId}/certificate-exceptions")
    Call<LmsModels.MapEnvelope> setCertificateException(
            @Header("Authorization") String bearer,
            @Path("schoolId") String schoolId,
            @Body java.util.Map<String, Object> body);

    @GET("lms/submissions/queue")
    Call<LmsModels.QueueEnvelope> submissionQueue(@Header("Authorization") String bearer);

    @PATCH("lms/submissions/{id}/mark")
    Call<LmsModels.MarkEnvelope> markSubmission(
            @Header("Authorization") String bearer,
            @Path("id") String submissionId,
            @Body LmsModels.MarkBody body);

    @GET("lms/admin/mentees/{mentorId}/progress")
    Call<LmsModels.MenteesEnvelope> menteeProgress(
            @Header("Authorization") String bearer,
            @Path("mentorId") String mentorId);

    @GET("lms/assignments/me")
    Call<LmsModels.AssignmentsEnvelope> myAssignments(
            @Header("Authorization") String bearer);

    @POST("lms/assignments")
    Call<LmsModels.AssignmentEnvelope> createAssignment(
            @Header("Authorization") String bearer,
            @Body LmsModels.AssignmentBody body);

    @GET("lms/events/public")
    Call<LmsModels.HubEventsEnvelope> publicHubEvents(
            @Header("Authorization") String bearer,
            @Query("filter") String filter);

    @GET("lms/events/public")
    Call<LmsModels.HubEventsEnvelope> publicHubEvents(
            @Query("filter") String filter);

    @GET("lms/events/public/{eventId}")
    Call<LmsModels.HubEventEnvelope> publicHubEvent(
            @Header("Authorization") String bearer,
            @Path("eventId") String eventId);

    @POST("lms/events")
    Call<LmsModels.HubEventEnvelope> createHubEvent(
            @Header("Authorization") String bearer,
            @Body LmsModels.CreateHubEventBody body);

    @POST("lms/youtube/live")
    Call<LmsModels.YouTubeLiveEnvelope> createYouTubeLive(
            @Header("Authorization") String bearer,
            @Body LmsModels.CreateHubEventBody body);

    @GET("lms/youtube/live/{eventId}/telemetry")
    Call<LmsModels.LiveTelemetryEnvelope> liveTelemetry(
            @Header("Authorization") String bearer,
            @Path("eventId") String eventId);

    @POST("lms/events/{eventId}/reserve")
    Call<LmsModels.ReserveEventEnvelope> reserveEvent(
            @Header("Authorization") String bearer,
            @Path("eventId") String eventId,
            @Body LmsModels.ReserveEventBody body);

    @DELETE("lms/events/{eventId}")
    Call<LmsModels.DeleteHubEventEnvelope> deleteHubEvent(
            @Header("Authorization") String bearer,
            @Path("eventId") String eventId);

    @PATCH("lms/events/{eventId}/live-status")
    Call<LmsModels.HubEventEnvelope> updateHubLiveStatus(
            @Header("Authorization") String bearer,
            @Path("eventId") String eventId,
            @Body LmsModels.LiveStatusBody body);

    @POST("lms/events/{eventId}/attendance")
    Call<LmsModels.MapEnvelope> recordLiveAttendance(
            @Header("Authorization") String bearer,
            @Path("eventId") String eventId,
            @Body java.util.Map<String, Object> body);

    @GET("lms/events/{eventId}/attendance")
    Call<LmsModels.LiveAttendanceEnvelope> liveAttendance(
            @Header("Authorization") String bearer,
            @Path("eventId") String eventId);

    @GET("lms/events/{eventId}/live-state")
    Call<LmsModels.LiveStateEnvelope> liveState(
            @Header("Authorization") String bearer,
            @Path("eventId") String eventId);

    @GET("lms/events/{eventId}/chat")
    Call<LmsModels.LiveChatHistoryEnvelope> liveChatHistory(
            @Header("Authorization") String bearer,
            @Path("eventId") String eventId,
            @Query("before") String before,
            @Query("limit") int limit);

    @POST("lms/events/{eventId}/chat")
    Call<LmsModels.MapEnvelope> postLiveChat(
            @Header("Authorization") String bearer,
            @Path("eventId") String eventId,
            @Body java.util.Map<String, String> body);

    @GET("lms/app/android")
    Call<LmsModels.AppReleaseEnvelope> getAppRelease();

    @POST("lms/app/android/download-url")
    Call<LmsModels.AppReleaseEnvelope> getAppDownloadUrl(
            @Header("Authorization") String bearer);
}
