package com.app.nisisiafrica.data.Model;

import java.util.List;
import java.util.Map;

/**
 * LMS wire models matching nelsen-savanna lms-api-contract.js envelopes.
 * Concrete envelope types (not generics) so Gson/Retrofit can deserialize.
 */
public final class LmsModels {
    private LmsModels() {}

    public static class TracksEnvelope {
        public boolean ok;
        public String source;
        public TracksData data;
        public String error;
    }

    public static class TrackDetailEnvelope {
        public boolean ok;
        public String source;
        public TrackDetailData data;
        public String error;
    }

    public static class ModuleDetailEnvelope {
        public boolean ok;
        public String source;
        public ModuleDetailData data;
        public String error;
    }

    public static class LessonDetailEnvelope {
        public boolean ok;
        public String source;
        public LessonDetailData data;
        public String error;
    }

    public static class ProfileUpdateBody {
        public String displayName;
        public String firstName;
        public String lastName;
        public String photoUrl;
        public String bio;

        public ProfileUpdateBody(String displayName, String firstName, String lastName,
                                 String photoUrl, String bio) {
            this.displayName = displayName;
            this.firstName = firstName;
            this.lastName = lastName;
            this.photoUrl = photoUrl;
            this.bio = bio;
        }
    }

    public static class UploadedMaterialDto {
        public String mediaId;
        public String filename;
        public String mimeType;
        public long sizeBytes;
        public String trackId;
        public String trackTitle;
        public String lessonId;
        public String lessonTitle;
        public String scope;
        public long createdAt;
        public String playbackUrl;
        public long playbackExpiresAt;
    }

    public static class UploadedMaterialsData {
        public List<UploadedMaterialDto> materials;
    }

    public static class UploadedMaterialsEnvelope {
        public boolean ok;
        public String source;
        public UploadedMaterialsData data;
        public String error;
    }

    public static class MeEnvelope {
        public boolean ok;
        public String source;
        public Map<String, Object> data;
        public String error;
    }

    public static class MapEnvelope {
        public boolean ok;
        public String source;
        public Map<String, Object> data;
        public String error;
    }

    public static class StoryViewerDto {
        public String uid;
        public String name;
        public String photoUrl;
        public long viewedAt;
    }

    public static class StoryViewersData {
        public String storyId;
        public int count;
        public long views;
        public List<StoryViewerDto> viewers;
    }

    public static class StoryViewersEnvelope {
        public boolean ok;
        public String source;
        public StoryViewersData data;
        public String error;
    }

    public static class EnrollmentEnvelope {
        public boolean ok;
        public String source;
        public EnrollmentData data;
        public String error;
    }

    public static class EnrollmentData {
        public Enrollment enrollment;
        public String code;
        public String trackId;
        public TrackPrice price;
        public PaymentHint payment;
    }

    public static class TrackPrice {
        public boolean isPaid;
        public int amountMinor;
        public String currency;
    }

    public static class PaymentHint {
        public String provider;
        public String checkoutEndpoint;
        public String method;
    }

    public static class CheckoutBody {
        public String trackId;
        public String platform = "android";
        public Integer expectedAmountMinor;
        public String expectedCurrency;
        public String email;
        public CheckoutBody(String trackId) { this.trackId = trackId; }
    }

    public static class CheckoutData {
        public String purchaseId;
        public String trackId;
        public String status;
        public Integer amountMinor;
        public String currency;
        public Boolean alreadyOwned;
        public String courseTitle;
        public String provider;
        public String providerName;
        public String reference;
        public String mode;
        public String checkoutUrl;
        public String message;
        public String channel;
        public Long paidAt;
        public Boolean enrolled;
        public String code;
    }

    public static class CheckoutEnvelope {
        public boolean ok;
        public String source;
        public CheckoutData data;
        public String error;
    }

    public static class PurchaseDto {
        public String purchaseId;
        public String trackId;
        public String courseTitle;
        public String schoolId;
        public int amountMinor;
        public String currency;
        public String status;
        public String provider;
        public long createdAt;
        public Long paidAt;
    }

    public static class PurchasesData {
        public List<PurchaseDto> purchases;
    }

    public static class PurchasesEnvelope {
        public boolean ok;
        public String source;
        public PurchasesData data;
        public String error;
    }

    public static class MilestoneDto {
        public String milestoneId;
        public String lessonId;
        public String title;
        public long releaseAt;
        public Long dueAt;
        public int order;
        public boolean requiresPreviousCompletion;
        public boolean released;
        public boolean previousComplete;
        public boolean available;
        public boolean completed;
        public Boolean overdue;
        public String lockedReason;
    }

    public static class CohortRunDto {
        public String runId;
        public String cohortId;
        public List<MilestoneDto> milestones;
    }

    public static class QuizOptionDto {
        public String id;
        public String text;
    }

    public static class LessonQuizDto {
        public String mode;
        public String prompt;
        public String quizId;
        public Integer version;
        public List<QuizOptionDto> options;
        public List<QuizQuestionDto> questions;
        public Integer passingScore;
    }

    public static class QuizQuestionDto {
        public String id;
        public String prompt;
        public List<QuizOptionDto> options;
        public String correctOptionId;
    }

    public static class SchoolDirectoryEnvelope {
        public boolean ok;
        public SchoolDirectoryData data;
        public String error;
    }

    public static class SchoolDirectoryData {
        public java.util.List<SchoolDirectoryMember> members;
    }

    public static class SchoolDirectoryMember {
        public String uid;
        public String schoolId;
        public String name;
        public String avatarUrl;
        public String role;
    }

    public static class EnrollmentListEnvelope {
        public boolean ok;
        public String source;
        public EnrollmentsData data;
        public String error;
    }

    public static class EnrollmentsData {
        public List<Enrollment> enrollments;
    }

    public static class ProgressEnvelope {
        public boolean ok;
        public String source;
        public ProgressData data;
        public String error;
    }

    public static class ProgressData {
        public Progress progress;
        public Enrollment enrollment;
    }

    public static class ProgressMapEnvelope {
        public boolean ok;
        public String source;
        public ProgressMapData data;
        public String error;
    }

    public static class ProgressMapData {
        public Map<String, Object> byLessonId;
        public Map<String, Object> byTrackId;
    }

    /** CourseItem-compatible track card + LMS extras. */
    public static class TrackCard {
        public String courseId;
        public String tutorId;
        public String courseImageUrl;
        public String tutorAvatarUrl;
        public String tutorName;
        public String courseTitle;
        /** API may send number or string — use [asString]. */
        public Object duration;
        public Object lessons;
        public String courseLink;
        public boolean isLiked;
        public String trackId;
        public String schoolId;
        public String programSlug;
        public String does;
        public float trackPercent;
        public boolean enrolled;
        public boolean ideEnabled;
        public List<String> audience;
        public int moduleCount;
        public TrackPrice price;

        public String durationString() {
            return asString(duration);
        }

        public String lessonsString() {
            return asString(lessons);
        }

        private static String asString(Object v) {
            return v == null ? "" : String.valueOf(v);
        }
    }

    public static class TracksData {
        public List<TrackCard> tracks;
    }

    public static class SchoolDto {
        public String schoolId;
        public String name;
        public String logoUrl;
        public String logo;
        public String imageUrl;
        public long createdAt;
        public long updatedAt;
    }

    public static class SchoolsData {
        public List<SchoolDto> schools;
    }

    public static class SchoolsEnvelope {
        public boolean ok;
        public String source;
        public SchoolsData data;
        public String error;
    }

    public static class MentorApplyBody {
        public String email;
        public String displayName;
        public Map<String, String> answers;
        public List<String> documentUrls;
        public String videoUrl;
    }

    public static class JoinSchoolBody {
        public String displayName;
        public JoinSchoolBody(String displayName) {
            this.displayName = displayName;
        }
    }

    public static class SchoolApplicationDto {
        public String id;
        public String schoolId;
        public String status;
    }

    public static class SchoolApplicationData {
        public SchoolApplicationDto application;
    }

    public static class SchoolApplicationEnvelope {
        public boolean ok;
        public String source;
        public SchoolApplicationData data;
        public String error;
    }

    public static class TrackDetailData {
        public TrackCard track;
        public List<ModuleDto> modules;
        public Map<String, Object> enrollment;
        public CohortRunDto cohortRun;
    }

    public static class ModuleDto {
        public String moduleId;
        public String trackId;
        public String title;
        public String does;
        public int estimatedMinutes;
        public int lessonCount;
        public float modulePercent;
        public String status;
        public Long releaseAt;
        public Long dueAt;
    }

    public static class ModuleDetailData {
        public ModuleDto module;
        public List<LessonDto> lessons;
    }

    public static class LessonDto {
        public String lessonId;
        public String moduleId;
        public String trackId;
        public String title;
        public String does;
        public String type;
        public int estimatedMinutes;
        public boolean hasQuiz;
        public boolean hasAssignment;
        public float lessonPercent;
        public String status;
        public String contentUrl;
        public String mediaId;
        public String playbackUrl;
        public Long playbackExpiresAt;
        public boolean isPdf;
        public int lastPage;
        public float contentPct;
        public String assignmentPrompt;
        public List<AssignmentQuestionDto> assignments;
        public LessonQuizDto quiz;
        public MilestoneDto milestone;
    }

    public static class AssignmentQuestionDto {
        public String id;
        public String title;
        public String prompt;
        public Long dueAt;
    }

    public static class LessonDetailData {
        public LessonDto lesson;
    }

    public static class MediaPlaybackData {
        public String url;
        public Long expiresAt;
        public String driver;
        public String mimeType;
        public Long durationSec;
    }

    public static class MediaPlaybackEnvelope {
        public boolean ok;
        public String source;
        public MediaPlaybackData data;
        public String error;
    }

    public static class Enrollment {
        public String uid;
        public String trackId;
        public String schoolId;
        public String status;
        public float trackPercent;
        public int modulesCompleted;
        public int modulesTotal;
        public int lessonsCompleted;
        public int lessonsTotal;
        public String mentorId;
        public long enrolledAt;
        public String platform;
        public String courseTitle;
        public String courseImageUrl;
        public String nextLessonId;
        public float progressPct;
        public String tutorId;
        public String tutorName;
        public String tutorAvatarUrl;
        public String duration;
        public String programSlug;
    }

    public static class Progress {
        public String lessonId;
        public String moduleId;
        public String trackId;
        public boolean opened;
        public float contentPct;
        public float quizPct;
        public float assignmentPct;
        public float lessonPercent;
        public float trackPercent;
        public float modulePercent;
        public String status;
        public String lastPlatform;
        public long updatedAt;
    }

    public static class EnrollBody {
        public String trackId;
        public String platform = "android";
        public EnrollBody(String trackId) { this.trackId = trackId; }
    }

    public static class ProgressBody {
        public boolean opened;
        /** Omitted when null so an "opened" ping does not reset progress. */
        public Float contentPct;
        public Float quizPct;
        public Integer watchSeconds;
        public Float watchPct;
        public String lastPlatform = "android";
        public ProgressBody(boolean opened, Float contentPct, Float quizPct) {
            this.opened = opened;
            this.contentPct = contentPct;
            this.quizPct = quizPct;
        }
    }

    public static class ProgressSyncItem {
        public String lessonId;
        public ProgressBody progress;
        public ProgressSyncItem(String lessonId, ProgressBody progress) {
            this.lessonId = lessonId;
            this.progress = progress;
        }
    }
    public static class ProgressSyncBody {
        public List<ProgressSyncItem> updates;
        public ProgressSyncBody(List<ProgressSyncItem> updates) { this.updates = updates; }
    }
    public static class ProgressSyncData {
        public String idempotencyKey;
        public List<ProgressData> results;
    }
    public static class ProgressSyncEnvelope {
        public boolean ok;
        public String source;
        public ProgressSyncData data;
        public String error;
    }

    public static class QuizBody {
        public Integer score;
        public Boolean passed;
        public String selectedOptionId;
        public Map<String, String> answers;
        public String lastPlatform = "android";
        public QuizBody(int score, boolean passed) {
            this.score = score;
            this.passed = passed;
        }
        public static QuizBody option(String selectedOptionId) {
            QuizBody body = new QuizBody(0, false);
            body.score = null;
            body.passed = null;
            body.selectedOptionId = selectedOptionId;
            return body;
        }
        public static QuizBody answers(Map<String, String> answers) {
            QuizBody body = new QuizBody(0, false);
            body.score = null;
            body.passed = null;
            body.answers = answers;
            return body;
        }
    }

    public static class QuizData {
        public String lessonId;
        public float quizPct;
        public Float lessonPercent;
        public Float trackPercent;
    }

    public static class QuizEnvelope {
        public boolean ok;
        public QuizData data;
        public String error;
    }

    public static class AttachmentDto {
        public String mediaId;
        public String filename;
        public String mimeType;
        public long sizeBytes;
    }

    public static class SubmissionBody {
        public String lessonId;
        public String text;
        public String platform = "android";
        public String assignmentId;
        public java.util.List<String> attachmentMediaIds;
        public SubmissionBody(String lessonId, String text) {
            this(lessonId, text, null);
        }
        public SubmissionBody(String lessonId, String text, String assignmentId) {
            this.lessonId = lessonId;
            this.text = text;
            this.assignmentId = assignmentId;
        }
    }

    public static class SubmissionDto {
        public String id;
        public String assignmentId;
        public String lessonId;
        public String trackId;
        public String status;
        public String text;
        public Float score;
        public String feedback;
        public java.util.List<AttachmentDto> attachments;
        public long submittedAt;
    }

    public static class SubmissionData {
        public SubmissionDto submission;
    }

    public static class SubmissionEnvelope {
        public boolean ok;
        public SubmissionData data;
        public String error;
    }

    public static class SubmissionListData {
        public java.util.List<SubmissionDto> submissions;
    }

    public static class SubmissionListEnvelope {
        public boolean ok;
        public SubmissionListData data;
        public String error;
    }

    public static class CertificateDto {
        public String trackId;
        public String courseTitle;
        public long issuedAt;
        public String verifyUrl;
        public float trackPercent;
    }

    public static class CertificatesData {
        public java.util.List<CertificateDto> certificates;
    }

    public static class CertificatesEnvelope {
        public boolean ok;
        public CertificatesData data;
        public String error;
    }

    public static class QueueItemDto {
        public String id;
        public String lessonId;
        public String lessonTitle;
        public String trackId;
        public String menteeId;
        public String menteeName;
        public String text;
        public String assignmentId;
        public String assignmentTitle;
        public String assignmentPrompt;
        public java.util.List<AttachmentDto> attachments;
        public long submittedAt;
    }

    public static class QueueData {
        public java.util.List<QueueItemDto> queue;
    }

    public static class QueueEnvelope {
        public boolean ok;
        public QueueData data;
        public String error;
    }

    public static class MarkBody {
        public int score;
        public Boolean passed;
        public String feedback;
        public MarkBody(int score, boolean passed, String feedback) {
            this.score = score;
            this.passed = passed;
            this.feedback = feedback;
        }
    }

    public static class MarkEnvelope {
        public boolean ok;
        public String error;
    }

    public static class MenteeProgressDto {
        public String uid;
        public String displayName;
        public String trackId;
        public float trackPercent;
        public long lastActiveAt;
    }

    public static class MenteesData {
        public java.util.List<MenteeProgressDto> mentees;
    }

    public static class MenteesEnvelope {
        public boolean ok;
        public MenteesData data;
        public String error;
    }

    public static class AssignmentDto {
        public String id;
        public String title;
        public String prompt;
        public String trackId;
        public String lessonId;
        public String assigneeUid;
        public Long dueAt;
        public long createdAt;
        public java.util.List<AttachmentDto> attachments;
    }

    public static class AssignmentBody {
        public String title;
        public String prompt;
        public String trackId;
        public String assigneeUid;
        public java.util.List<String> attachmentMediaIds;
        public AssignmentBody(String title, String prompt, String trackId, String assigneeUid) {
            this.title = title;
            this.prompt = prompt;
            this.trackId = trackId;
            this.assigneeUid = assigneeUid;
        }
    }

    public static class AssignmentsData {
        public java.util.List<AssignmentDto> assignments;
    }

    public static class AssignmentsEnvelope {
        public boolean ok;
        public AssignmentsData data;
        public String error;
    }

    public static class AssignmentData {
        public AssignmentDto assignment;
    }

    public static class AssignmentEnvelope {
        public boolean ok;
        public AssignmentData data;
        public String error;
    }

    /** Hub event — same shape as Firebase Event + seatsTaken from API. */
    public static class HubEventDto {
        public String eventId;
        public String title;
        public long date;
        public String startTime;
        public String endTime;
        public String eventType;
        public String mentorId;
        public String menteeId;
        public String mentorName;
        public String menteeName;
        public int status;
        public String liveStatus;
        public String liveAvailability;
        public String description;
        public String mode;
        public String location;
        public String meetingLink;
        public String program;
        public int seats;
        public int seatsTaken;
        public String price;
        public boolean reservedByMe;
        public String audienceScope;
        public String schoolId;
        public String trackId;
        public String youtubePrivacy;
        public Long liveNotifiedAt;
        public String createdBy;
    }

    public static class HubEventsData {
        public java.util.List<HubEventDto> events;
    }

    public static class HubEventsEnvelope {
        public boolean ok;
        public HubEventsData data;
        public String error;
    }

    public static class HubEventData {
        public HubEventDto event;
    }

    public static class HubEventEnvelope {
        public boolean ok;
        public HubEventData data;
        public String error;
    }

    public static class CreateHubEventBody {
        public String title;
        public long date;
        public String startTime;
        public String endTime;
        public String description;
        public String mode;
        public String location;
        public String meetingLink;
        public String program;
        public int seats;
        public String price;
        public String eventType = "event";
        public int status = 0;
        public String liveStatus;
        public String audienceScope;
        public String schoolId;
        public String trackId;
        public String youtubePrivacy = "unlisted";

        public CreateHubEventBody(
                String title,
                long date,
                String startTime,
                String endTime,
                String description,
                String mode,
                String location,
                String meetingLink,
                String program,
                int seats,
                String price) {
            this.title = title;
            this.date = date;
            this.startTime = startTime;
            this.endTime = endTime;
            this.description = description;
            this.mode = mode;
            this.location = location;
            this.meetingLink = meetingLink;
            this.program = program;
            this.seats = seats;
            this.price = price;
        }
    }

    public static class YouTubeLiveData {
        public HubEventDto event;
        public String broadcastId;
        public String streamId;
        public String channelId;
        public String channelTitle;
        public String youtubeUrl;
        /** Ephemeral RTMPS endpoint including the stream name/key. Never persist this. */
        public String ingestUrl;
    }

    public static class YouTubeLiveEnvelope {
        public boolean ok;
        public YouTubeLiveData data;
        public String error;
    }

    public static class LiveStatusBody {
        public String liveStatus;
        public String meetingLink;

        public LiveStatusBody(String liveStatus) {
            this.liveStatus = liveStatus;
        }

        public LiveStatusBody(String liveStatus, String meetingLink) {
            this.liveStatus = liveStatus;
            this.meetingLink = meetingLink;
        }
    }

    public static class ReserveEventBody {
        public String fullName;
        public String email;
        public String phone;
        public String program;
    }

    public static class ReserveEventData {
        public String reservationId;
        public String eventId;
        public int seatsTaken;
        public int seatsLeft;
        public int seatsTotal;
    }

    public static class ReserveEventEnvelope {
        public boolean ok;
        public ReserveEventData data;
        public String error;
    }

    public static class DeleteHubEventData {
        public boolean deleted;
        public String eventId;
    }

    public static class DeleteHubEventEnvelope {
        public boolean ok;
        public DeleteHubEventData data;
        public String error;
    }

    public static class IdeConfigDto { public String trackId,language,starter,stdin; public java.util.List<String> languages; public Integer maxSourceBytes; }
    public static class IdeConfigEnvelope { public boolean ok; public IdeConfigDto data; public String source,error; }

    public static class IdeRunBody { public String language, source, stdin; public IdeRunBody(String language,String source,String stdin){this.language=language;this.source=source;this.stdin=stdin;} }
    public static class IdeRunResult { public String language,stdout,stderr,html; public Integer exitCode; public boolean passed; }
    public static class IdeRunEnvelope { public boolean ok; public IdeRunResult data; public String source,error; }

    public static class AppReleaseDto {
        public boolean available;
        public String fileName;
        public String versionName;
        public Integer versionCode;
        public Long sizeBytes;
        public String sha256;
        public String updatedAt;
        public String downloadUrl;
        public Long downloadExpiresAt;
    }

    public static class AppReleaseEnvelope {
        public boolean ok;
        public AppReleaseDto data;
        public String error;
    }

    public static class LiveChatMessageDto {
        public String id;
        public String message;
        public String publishedAt;
        public String author;
        public String avatarUrl;
        public boolean isOwner;
        public boolean isModerator;
    }


    public static class LivePresenceAttendee {
        public String uid;
        public String displayName;
        public long firstJoinedAt;
        public long lastSeenAt;
        public int watchSeconds;
    }

    public static class NativeLiveChatMessage {
        public String id;
        public String uid;
        public String author;
        public String message;
        public long createdAt;
    }

    public static class LiveAttendanceData {
        public String eventId;
        public int uniqueAttendees;
        public long totalWatchSeconds;
        public List<LivePresenceAttendee> attendees;
    }

    public static class LiveAttendanceEnvelope {
        public boolean ok;
        public LiveAttendanceData data;
        public String error;
    }

    public static class LiveStateData {
        public String eventId;
        public String liveStatus;
        public String liveAvailability;
        public String meetingLink;
        public int concurrentViewers;
        public List<LivePresenceAttendee> attendees;
        public List<NativeLiveChatMessage> chat;
        public boolean chatHasMore;
        public String chatNextCursor;
    }

    public static class LiveChatHistoryData {
        public String eventId;
        public List<NativeLiveChatMessage> messages;
        public boolean hasMore;
        public String nextCursor;
    }

    public static class LiveChatHistoryEnvelope {
        public boolean ok;
        public LiveChatHistoryData data;
        public String error;
    }

    public static class LiveStateEnvelope {
        public boolean ok;
        public LiveStateData data;
        public String error;
    }

    public static class LiveTelemetryData {
        public String eventId;
        public int concurrentViewers;
        public int viewCount;
        public int likeCount;
        public String liveChatId;
        public List<LiveChatMessageDto> chat;
    }

    public static class LiveTelemetryEnvelope {
        public boolean ok;
        public String source;
        public LiveTelemetryData data;
        public String error;
    }
}
