export const LMS_API_BASE =
  import.meta.env.VITE_LMS_API_BASE ??
  "https://api.nelsen-savannah.co.ke";

export type SchoolMembershipDto = {
  id: string;
  schoolId: string;
  schoolName: string;
  uid: string | null;
  email: string;
  role: string;
  status: string;
  createdAt: number;
  updatedAt: number;
};

export type MeDto = {
  uid: string;
  email: string;
  displayName: string;
  firstName: string;
  lastName: string;
  photoUrl: string;
  bio?: string;
  userRole: "Mentee" | "Mentor" | "SchoolAdmin" | "SuperAdmin" | "Admin";
  /** Platform-wide role; userRole is scoped to the active school. */
  globalRole?: "Mentee" | "Mentor" | "SchoolAdmin" | "SuperAdmin" | "Admin";
  activeSchoolRole?: "Mentee" | "Mentor" | "SchoolAdmin" | "SuperAdmin" | "Admin";
  schoolId?: string | null;
  schoolName?: string | null;
  activeSchoolId?: string | null;
  memberships?: SchoolMembershipDto[];
  unaffiliated?: boolean;
  needsSchoolPick?: boolean;
  shell?: "student" | "mentor" | "school" | "admin";
  capabilities: Record<string, boolean>;
};

export type SchoolCatalogDto = {
  schoolId: string;
  name: string;
  logoUrl?: string | null;
  accentColor?: string | null;
  trackCount?: number;
};

export type TrackCardDto = {
  courseId: string;
  tutorId: string;
  courseImageUrl: string;
  tutorAvatarUrl: string;
  tutorName: string;
  courseTitle: string;
  duration: string;
  estimatedMinutes?: number;
  lessons: string;
  courseLink: string;
  isLiked: boolean;
  trackId: string;
  programSlug: string;
  does: string;
  trackPercent: number;
  enrolled: boolean;
  audience: string[];
  moduleCount: number;
  schoolId?: string;
  ideEnabled?: boolean;
  mentors?: { uid: string; displayName: string; avatarUrl?: string }[];
  price?: {
    isPaid: boolean;
    amountMinor: number;
    currency: string;
  };
};

export type EnrollmentDto = {
  uid: string;
  trackId: string;
  status: string;
  trackPercent: number;
  modulesCompleted: number;
  modulesTotal: number;
  lessonsCompleted: number;
  lessonsTotal: number;
  mentorId: string | null;
  enrolledAt: number;
  platform: string;
  courseTitle?: string;
  courseImageUrl?: string;
  nextLessonId?: string | null;
};

export type ModuleDto = {
  moduleId: string;
  trackId: string;
  title: string;
  does: string;
  estimatedMinutes: number;
  lessonCount: number;
  modulePercent?: number;
  status?: string;
  releaseAt?: number | null;
  dueAt?: number | null;
};

export type LessonDto = {
  lessonId: string;
  moduleId: string;
  trackId: string;
  title: string;
  does: string;
  type: string;
  estimatedMinutes: number;
  releaseAt?: number | null;
  dueAt?: number | null;
  hasQuiz: boolean;
  hasAssignment: boolean;
  lessonPercent: number;
  status: string;
  contentUrl?: string | null;
  mediaId?: string | null;
  playbackUrl?: string | null;
  playbackExpiresAt?: number | null;
  contentPct?: number;
  lastPage?: number;
  isPdf?: boolean;
  lab?: {
    language: string;
    starter: string;
    stdin: string;
    expectedStdout: string | null;
  } | null;
  bodyHtml?: string | null;
  quiz?: {
    mode: string;
    prompt: string;
    quizId?: string;
    version?: number;
    options?: { id: string; text: string }[];
    questions?: {
      id: string;
      prompt: string;
      type?: "single" | "multi_select" | "true_false" | "short_text";
      options?: { id: string; text: string }[];
      correctOptionId?: string;
      correctOptionIds?: string[];
      acceptedAnswers?: string[];
    }[];
    passingScore?: number;
  } | null;
  assignmentPrompt?: string | null;
  assignments?: {
    id: string;
    title: string;
    prompt: string;
    dueAt?: number | null;
  }[];
  milestone?: {
    milestoneId: string;
    lessonId: string;
    title: string | null;
    releaseAt: number;
    dueAt?: number | null;
    order: number;
    requiresPreviousCompletion?: boolean;
    released: boolean;
    previousComplete: boolean;
    available: boolean;
    completed: boolean;
    overdue?: boolean;
    lockedReason: string | null;
  } | null;
};

export type LmsAttachmentDto = {
  mediaId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
};

export type SubmissionDto = {
  id: string;
  lessonId: string;
  trackId: string;
  moduleId: string;
  uid: string;
  status: string;
  text: string;
  score: number | null;
  feedback: string | null;
  assignmentId?: string | null;
  attachments?: LmsAttachmentDto[];
  submittedAt: number;
  markedAt: number | null;
};

export type QueueItemDto = {
  id: string;
  lessonId: string;
  lessonTitle: string;
  trackId: string;
  menteeId: string;
  menteeName: string;
  menteeAvatar: string;
  text: string;
  assignmentId?: string | null;
  assignmentTitle?: string | null;
  assignmentPrompt?: string | null;
  attachments?: LmsAttachmentDto[];
  submittedAt: number;
};

export type MenteeProgressDto = {
  uid: string;
  displayName: string;
  photoUrl: string;
  trackId: string;
  trackPercent: number;
  lastActiveAt: number;
};

export type AssignmentDto = {
  id: string;
  schoolId: string | null;
  trackId: string | null;
  lessonId: string | null;
  title: string;
  prompt: string;
  /** Mentor-only; omitted from student inbox. */
  modelAnswer?: string;
  assignedBy: string;
  assigneeUid: string | null;
  cohort: string | null;
  dueAt: number | null;
  createdAt: number;
  attachments?: LmsAttachmentDto[];
};

export type SchoolDto = {
  schoolId: string;
  name: string;
  createdAt: number;
  updatedAt: number;
};

export type YouTubeConnectionDto = {
  connected: boolean;
  scopeType: "platform" | "school";
  scopeId: string;
  channelId?: string;
  channelTitle?: string;
  connectedBy?: string;
  updatedAt?: number;
};

export async function fetchYouTubeConnection(
  idToken: string,
  schoolId?: string,
) {
  const q = schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : "";
  return lmsFetch<YouTubeConnectionDto>(
    `/lms/youtube/connection${q}`,
    idToken,
  );
}

export async function createYouTubeConnectUrl(
  idToken: string,
  schoolId?: string,
) {
  return lmsFetch<YouTubeConnectionDto & { authUrl: string }>(
    "/lms/youtube/connect-url",
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(schoolId ? { schoolId } : {}),
    },
  );
}

export type SchoolMemberDto = {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  userRole: string;
  schoolId: string;
  status?: string;
  inviteUrl?: string | null;
};

export type CertificateDto = {
  trackId: string;
  learnerName: string;
  courseTitle: string;
  issuedAt: number;
  verifyUrl: string;
  pdfUrl: string | null;
  certificateId: string;
  trackPercent: number;
  overallScore: number;
};

export type TrackDetailDto = {
  track: TrackCardDto;
  modules: ModuleDto[];
  enrollment: {
    trackId: string;
    trackPercent: number;
    status: string;
  } | null;
  cohortRun?: {
    runId: string | null;
    cohortId: string | null;
    milestones: NonNullable<LessonDto["milestone"]>[];
  };
};

export type ModuleDetailDto = {
  module: ModuleDto;
  lessons: LessonDto[];
};

export type ProgressMapDto = {
  byLessonId: Record<
    string,
    {
      lessonPercent: number;
      status: string;
      contentPct: number;
      updatedAt: number;
    }
  >;
  byTrackId: Record<
    string,
    {
      trackPercent: number;
      status: string;
      nextLessonId?: string | null;
    }
  >;
};

export type LmsEnvelope<T> = {
  ok: boolean;
  source: "postgres" | "sqlite" | "rtdb";
  data: T | null;
  error: string | null;
};

async function lmsFetch<T>(
  path: string,
  idToken?: string | null,
  init?: RequestInit,
): Promise<LmsEnvelope<T>> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (idToken) headers.Authorization = `Bearer ${idToken}`;
  const res = await fetch(`${LMS_API_BASE}${path}`, { ...init, headers });
  const json = (await res.json()) as LmsEnvelope<T>;
  if (!res.ok && !json.error) {
    return {
      ok: false,
      source: json.source ?? "sqlite",
      data: null,
      error: `HTTP ${res.status}`,
    };
  }
  return json;
}

export async function fetchLmsMe(idToken: string) {
  const envelope = await lmsFetch<MeDto>("/lms/me", idToken);
  if (envelope.ok && envelope.data?.uid) {
    const { writeCachedMe } = await import("@/lib/lmsMeCache");
    writeCachedMe(envelope.data);
  }
  return envelope;
}

export type AssistantConfigDto = {
  name: string;
  enabled: boolean;
  available: boolean;
  dailyCap: number;
};

export type AssistantMessageDto = {
  messageId: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
};

export async function fetchAssistantConfig(idToken: string) {
  return lmsFetch<AssistantConfigDto>("/lms/assistant", idToken);
}

export async function fetchAssistantHistory(idToken: string) {
  return lmsFetch<{ messages: AssistantMessageDto[] }>("/lms/assistant/history", idToken);
}

export async function postAssistantChat(
  idToken: string,
  body: { message: string; trackId?: string; screen?: string },
) {
  return lmsFetch<{ reply: string; messageId: string; createdAt: number }>(
    "/lms/assistant/chat",
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function patchMyProfile(
  idToken: string,
  body: {
    displayName?: string;
    firstName?: string;
    lastName?: string;
    photoUrl?: string;
    bio?: string;
  },
) {
  return lmsFetch<MeDto>("/lms/me/profile", idToken, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function uploadProfilePhoto(idToken: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  form.append("folder", "profile_media");
  const res = await fetch(`${LMS_API_BASE}/media/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}` },
    body: form,
  });
  const json = (await res.json().catch(() => null)) as
    | { success?: boolean; url?: string; error?: string }
    | null;
  if (!res.ok || !json?.success || !json.url) {
    throw new Error(json?.error || `Photo upload failed (HTTP ${res.status})`);
  }
  return json.url;
}

export type AndroidAppReleaseDto = {
  available: boolean;
  fileName?: string;
  versionName?: string;
  versionCode?: number;
  sizeBytes?: number;
  sha256?: string;
  updatedAt?: string;
  gitSha?: string;
  runId?: string;
};

export type AndroidAppDownloadUrlDto = AndroidAppReleaseDto & {
  downloadUrl: string;
  downloadExpiresAt: number;
};

export async function fetchAndroidAppRelease(idToken: string) {
  return lmsFetch<AndroidAppReleaseDto>("/lms/app/android", idToken);
}

/** Mint a short-lived URL for a real browser download (progress bar). */
export async function fetchAndroidApkDownloadUrl(idToken: string) {
  return lmsFetch<AndroidAppDownloadUrlDto>(
    "/lms/app/android/download-url",
    idToken,
    { method: "POST" },
  );
}

/** @deprecated Prefer fetchAndroidApkDownloadUrl + window navigation. */
export async function downloadAndroidApk(
  idToken: string,
): Promise<{ blob: Blob; fileName: string }> {
  const res = await fetch(`${LMS_API_BASE}/lms/app/android/download`, {
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: "application/vnd.android.package-archive",
    },
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const json = (await res.json()) as LmsEnvelope<unknown>;
      if (json.error) message = json.error;
    } catch {
      /* binary error body */
    }
    throw new Error(message);
  }
  const disposition = res.headers.get("Content-Disposition") || "";
  const match = /filename="([^"]+)"/i.exec(disposition);
  const fileName = match?.[1] || "nelsen-savannah.apk";
  const blob = await res.blob();
  return { blob, fileName };
}

export async function setActiveSchool(idToken: string, schoolId: string) {
  return lmsFetch<{ activeSchoolId: string; schoolName: string }>(
    "/lms/me/active-school",
    idToken,
    {
      method: "PATCH",
      body: JSON.stringify({ schoolId }),
    },
  );
}

export async function fetchLmsTracks(idToken: string, schoolId?: string | null) {
  const q = schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : "";
  return lmsFetch<{ tracks: TrackCardDto[] }>(`/lms/tracks${q}`, idToken);
}

export async function fetchSchoolsCatalog(idToken: string) {
  return lmsFetch<{ schools: SchoolCatalogDto[] }>(
    "/lms/schools/catalog",
    idToken,
    { cache: "no-store" },
  );
}

/** Mentee applies to join a school (pending until school admin approves). */
export async function applyToJoinSchool(
  idToken: string,
  schoolId: string,
  displayName?: string,
) {
  return lmsFetch<{
    membership?: SchoolMembershipDto;
    pending?: boolean;
    alreadyMember?: boolean;
  }>(`/lms/schools/${encodeURIComponent(schoolId)}/join-requests`, idToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ displayName: displayName || "" }),
  });
}

export async function fetchLmsTrack(idToken: string, trackId: string) {
  return lmsFetch<TrackDetailDto>(
    `/lms/tracks/${encodeURIComponent(trackId)}`,
    idToken,
  );
}

export async function fetchLmsTrackOutline(idToken: string, trackId: string) {
  return lmsFetch<{
    trackId: string;
    modules: (ModuleDto & { lessons: LessonDto[] })[];
  }>(`/lms/tracks/${encodeURIComponent(trackId)}/lessons`, idToken);
}

export async function fetchLmsModule(idToken: string, moduleId: string) {
  return lmsFetch<ModuleDetailDto>(
    `/lms/modules/${encodeURIComponent(moduleId)}`,
    idToken,
  );
}

export async function fetchLmsLesson(idToken: string, lessonId: string) {
  return lmsFetch<{ lesson: LessonDto }>(
    `/lms/lessons/${encodeURIComponent(lessonId)}`,
    idToken,
  );
}

export async function runTrackIde(
  idToken: string,
  trackId: string,
  body: { language: string; source: string; stdin?: string },
) {
  return lmsFetch<{
    language: string;
    stdout: string;
    stderr: string;
    html?: string;
    exitCode?: number;
    passed: boolean;
  }>(`/lms/tracks/${encodeURIComponent(trackId)}/ide/run`, idToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function runLessonLab(
  idToken: string,
  lessonId: string,
  body: { source: string; stdin?: string },
) {
  return lmsFetch<{
    language: string;
    stdout: string;
    stderr: string;
    html?: string;
    exitCode?: number;
    passed: boolean;
    contentPct: number;
  }>(`/lms/lessons/${encodeURIComponent(lessonId)}/run`, idToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function enrollInTrack(idToken: string, trackId: string) {
  return lmsFetch<{
    enrollment?: EnrollmentDto;
    code?: string;
    trackId?: string;
    price?: { isPaid: boolean; amountMinor: number; currency: string };
    payment?: Partial<PaymentConfig> & { provider: string; checkoutEndpoint: string; method: string };
  }>("/lms/enrollments", idToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trackId, platform: "web" }),
  });
}

export async function unenrollFromTrack(idToken: string, trackId: string) {
  return lmsFetch<{ unenrolled?: boolean; trackId?: string }>(
    `/lms/enrollments/${encodeURIComponent(trackId)}`,
    idToken,
    { method: "DELETE" },
  );
}

export type PaymentConfig = {
  provider: string;
  displayName: string;
  available: boolean;
  mode: "live" | "test" | "direct" | "demo" | null;
};

export type PaymentDto = {
  purchaseId: string;
  trackId: string;
  courseTitle?: string;
  status: string;
  amountMinor?: number;
  currency?: string;
  provider?: string;
  providerName?: string;
  reference?: string;
  mode?: string;
  platform?: string;
  channel?: string | null;
  checkoutUrl?: string | null;
  createdAt?: number;
  paidAt?: number | null;
  refundedMinor?: number;
  enrolled?: boolean;
  message?: string | null;
  alreadyOwned?: boolean;
  code?: string;
};

export async function checkoutTrack(
  idToken: string,
  trackId: string,
  options: { expectedAmountMinor?: number; expectedCurrency?: string; email?: string } = {},
) {
  return lmsFetch<PaymentDto>("/lms/checkout", idToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trackId, platform: "web", ...options }),
  });
}

export async function fetchPaymentConfig(idToken: string) {
  return lmsFetch<PaymentConfig>("/lms/payments/config", idToken);
}

export async function verifyPayment(idToken: string, purchaseId: string) {
  return lmsFetch<PaymentDto>(
    `/lms/payments/${encodeURIComponent(purchaseId)}/verify`,
    idToken,
    { method: "POST" },
  );
}

export async function refundPayment(idToken: string, purchaseId: string, reason: string) {
  return lmsFetch<PaymentDto>(
    `/lms/payments/${encodeURIComponent(purchaseId)}/refund`,
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    },
  );
}

export function paymentStatusLabel(status: string) {
  const labels: Record<string, string> = {
    initializing: "Starting checkout",
    initialization_unknown: "Awaiting confirmation",
    initialization_failed: "Checkout failed",
    pending: "Pending",
    paid: "Paid",
    failed: "Failed",
    expired: "Expired",
    review: "Under review",
    duplicate: "Duplicate payment",
    refund_pending: "Refund pending",
    refunded: "Refunded",
    partially_refunded: "Partially refunded",
  };
  return labels[status] || status;
}

export type PurchaseDto = {
  purchaseId: string;
  trackId: string;
  courseTitle: string;
  schoolId: string;
  amountMinor: number;
  currency: string;
  status: string;
  provider: string;
  providerReference?: string | null;
  channel?: string | null;
  createdAt: number;
  paidAt: number | null;
  entitlement?: { status: string; grantedAt: number; expiresAt: number | null } | null;
};

export async function fetchMyPurchases(idToken: string) {
  return lmsFetch<{ purchases: PurchaseDto[] }>("/lms/purchases/me", idToken);
}

export type CohortDto = {
  cohortId: string;
  schoolId: string;
  name: string;
  status: string;
  memberCount?: number;
  runCount?: number;
};

export async function fetchSchoolCohorts(idToken: string, schoolId: string) {
  return lmsFetch<{ cohorts: CohortDto[] }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/cohorts`,
    idToken,
  );
}

export async function createSchoolCohort(
  idToken: string,
  schoolId: string,
  body: { name: string },
) {
  return lmsFetch<{ cohort: CohortDto }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/cohorts`,
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function createCohortRun(
  idToken: string,
  schoolId: string,
  cohortId: string,
  body: { trackId: string },
) {
  return lmsFetch<{ run: { runId: string; cohortId: string; trackId: string } }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/cohorts/${encodeURIComponent(cohortId)}/runs`,
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function addCohortMember(
  idToken: string,
  schoolId: string,
  cohortId: string,
  uid: string,
) {
  return lmsFetch<{ member: { cohortId: string; uid: string; role: string } }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/cohorts/${encodeURIComponent(cohortId)}/members`,
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uid, role: "learner" }),
    },
  );
}

export async function createMilestone(
  idToken: string,
  schoolId: string,
  runId: string,
  body: {
    lessonId: string;
    releaseAt: number;
    dueAt?: number;
    requiresPreviousCompletion?: boolean;
    title?: string;
    order?: number;
  },
) {
  return lmsFetch<{ milestone: { milestoneId: string; lessonId: string } }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/cohort-runs/${encodeURIComponent(runId)}/milestones`,
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function setTrackPricing(
  idToken: string,
  schoolId: string,
  trackId: string,
  body: { amountMinor: number; currency?: string },
) {
  return lmsFetch<{ trackId: string; price: TrackCardDto["price"] }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/tracks/${encodeURIComponent(trackId)}/pricing`,
    idToken,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function authorLessonQuiz(
  idToken: string,
  schoolId: string,
  lessonId: string,
  body: {
    prompt?: string;
    options?: { id: string; text: string }[];
    correctOptionId?: string;
    questions?: {
      id: string;
      prompt: string;
      type?: "single" | "multi_select" | "true_false" | "short_text";
      options?: { id: string; text: string }[];
      correctOptionId?: string;
      correctOptionIds?: string[];
      acceptedAnswers?: string[];
    }[];
    runId?: string;
  },
) {
  return lmsFetch<{ quiz: { quizId: string; lessonId: string; version: number } }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/lessons/${encodeURIComponent(lessonId)}/quiz`,
    idToken,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function fetchMyEnrollments(idToken: string) {
  return lmsFetch<{ enrollments: EnrollmentDto[] }>(
    "/lms/enrollments/me",
    idToken,
  );
}

export async function patchLessonProgress(
  idToken: string,
  lessonId: string,
  body: {
    opened?: boolean;
    contentPct?: number;
    quizPct?: number;
    assignmentPct?: number;
    watchSeconds?: number;
    watchPct?: number;
    lastPlatform?: "web" | "android";
  },
) {
  return lmsFetch<{
    progress: {
      lessonId: string;
      lessonPercent: number;
      trackPercent: number;
      modulePercent: number;
      status: string;
      watchSeconds?: number;
      watchPct?: number;
    };
  }>(`/lms/progress/${lessonId}`, idToken, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, lastPlatform: body.lastPlatform || "web" }),
  });
}

export async function fetchMyProgress(idToken: string, trackId?: string) {
  const q = trackId ? `?trackId=${encodeURIComponent(trackId)}` : "";
  return lmsFetch<ProgressMapDto>(`/lms/progress/me${q}`, idToken);
}

export async function submitLessonQuiz(
  idToken: string,
  lessonId: string,
  body: {
    score?: number;
    passed?: boolean;
    selectedOptionId?: string;
    answers?: Record<string, string | string[]>;
    lastPlatform?: "web" | "android";
  },
) {
  return lmsFetch<{
    lessonId: string;
    quizPct: number;
    lessonPercent?: number;
    trackPercent?: number;
  }>(`/lms/lessons/${encodeURIComponent(lessonId)}/quiz`, idToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, lastPlatform: body.lastPlatform || "web" }),
  });
}

export async function submitAssignment(
  idToken: string,
  body: {
    lessonId?: string;
    text: string;
    platform?: string;
    assignmentId?: string;
    attachmentMediaIds?: string[];
  },
) {
  return lmsFetch<{ submission: SubmissionDto }>("/lms/submissions", idToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      lessonId: body.lessonId,
      text: body.text,
      platform: body.platform || "web",
      assignmentId: body.assignmentId,
      attachmentMediaIds: body.attachmentMediaIds || [],
    }),
  });
}

export async function fetchMySubmissions(idToken: string, trackId?: string) {
  const q = trackId ? `?trackId=${encodeURIComponent(trackId)}` : "";
  return lmsFetch<{ submissions: SubmissionDto[] }>(
    `/lms/submissions/me${q}`,
    idToken,
  );
}

export type CertificateExceptionStudentDto = {
  uid: string;
  email: string;
  displayName: string;
  score: number | null;
  completedAssessments: number;
  passed: boolean;
  enabled: boolean;
};

export async function fetchCertificateExceptions(
  idToken: string,
  schoolId: string,
  trackId?: string,
) {
  const q = trackId ? `?trackId=${encodeURIComponent(trackId)}` : "";
  return lmsFetch<{
    courses: { track_id: string; title: string }[];
    trackId?: string;
    students: CertificateExceptionStudentDto[];
  }>(`/lms/schools/${encodeURIComponent(schoolId)}/certificate-exceptions${q}`, idToken);
}

export async function setCertificateException(
  idToken: string,
  schoolId: string,
  body: { email: string; trackId: string; enabled: boolean },
) {
  return lmsFetch<{ email: string; enabled: boolean; certificateIssued: boolean }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/certificate-exceptions`,
    idToken,
    { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
  );
}

export async function fetchMyCertificates(idToken: string) {
  return lmsFetch<{ certificates: CertificateDto[] }>(
    "/lms/certificates/me",
    idToken,
  );
}

export async function downloadMyCertificatePdf(idToken: string, trackId: string) {
  const response = await fetch(
    `${LMS_API_BASE}/lms/certificates/${encodeURIComponent(trackId)}/download`,
    { headers: { Authorization: `Bearer ${idToken}` } },
  );
  if (!response.ok) {
    let message = "Could not download certificate";
    try {
      const payload = await response.json();
      message = payload.error || payload.message || message;
    } catch {
      // Keep the fallback message for non-JSON API errors.
    }
    throw new Error(message);
  }
  return response.blob();
}

export async function fetchSubmissionQueue(idToken: string) {
  return lmsFetch<{ queue: QueueItemDto[] }>("/lms/submissions/queue", idToken);
}

export async function markSubmission(
  idToken: string,
  submissionId: string,
  body: { score: number; passed?: boolean; feedback?: string },
) {
  return lmsFetch<{
    submission: {
      id: string;
      status: string;
      score: number;
      feedback: string;
      assignmentPct: number;
      lessonPercent: number | null;
      trackPercent: number | null;
    };
  }>(`/lms/submissions/${encodeURIComponent(submissionId)}/mark`, idToken, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchMenteeProgress(idToken: string, mentorId: string) {
  return lmsFetch<{ mentees: MenteeProgressDto[] }>(
    `/lms/admin/mentees/${encodeURIComponent(mentorId)}/progress`,
    idToken,
  );
}

export type TrackOverviewDto = {
  trackId: string;
  title: string;
  studentCount: number;
  avgProgress: number;
  chapters: {
    moduleId: string;
    title: string;
    does: string;
    releaseAt: number | null;
    dueAt: number | null;
    lessonCount: number;
    lessons: {
      lessonId: string;
      title: string;
      type: string;
      does: string;
      mediaId: string | null;
      hasQuiz: boolean;
    }[];
  }[];
  students: {
    uid: string;
    displayName: string;
    photoUrl: string;
    trackPercent: number;
    status: string;
    lastActiveAt: number;
  }[];
  assignments: {
    id: string;
    title: string;
    lessonId: string | null;
    createdAt: number;
    dueAt: number | null;
    completedCount: number;
    missingCount: number;
    students: {
      uid: string;
      displayName: string;
      status: string;
      score: number | null;
      submittedAt: number | null;
    }[];
  }[];
};

export type TrackStudentDetailDto = {
  trackId: string;
  student: {
    uid: string;
    displayName: string;
    photoUrl: string;
    trackPercent: number;
    status: string;
    lastActiveAt: number;
  };
  chapters: {
    moduleId: string;
    title: string;
    does: string;
    releaseAt: number | null;
    dueAt: number | null;
    lessons: {
      lessonId: string;
      title: string;
      type: string;
      does: string;
      hasQuiz: boolean;
      opened: boolean;
      contentPct: number;
      watchSeconds: number;
      watchPct: number;
      quizPct: number;
      assignmentPct: number;
      lessonPercent: number;
      status: string;
      submission: {
        submissionId: string;
        body: string;
        status: string;
        score: number | null;
        submittedAt: number;
      } | null;
    }[];
  }[];
};

export async function fetchTrackOverview(idToken: string, trackId: string) {
  return lmsFetch<TrackOverviewDto>(
    `/lms/admin/tracks/${encodeURIComponent(trackId)}/overview`,
    idToken,
  );
}

export async function fetchTrackStudentDetail(
  idToken: string,
  trackId: string,
  uid: string,
) {
  return lmsFetch<TrackStudentDetailDto>(
    `/lms/admin/tracks/${encodeURIComponent(trackId)}/overview/students/${encodeURIComponent(uid)}`,
    idToken,
  );
}

export async function createAssignment(
  idToken: string,
  body: {
    title: string;
    prompt?: string;
    modelAnswer?: string;
    trackId?: string;
    lessonId?: string;
    assigneeUid?: string;
    cohort?: string;
    dueAt?: number;
    attachmentMediaIds?: string[];
  },
) {
  return lmsFetch<{ assignment: AssignmentDto }>("/lms/assignments", idToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchMyAssignments(idToken: string) {
  return lmsFetch<{ assignments: AssignmentDto[] }>(
    "/lms/assignments/me",
    idToken,
  );
}

export async function fetchAssignedOutbox(idToken: string) {
  return lmsFetch<{ assignments: AssignmentDto[] }>(
    "/lms/assignments/assigned",
    idToken,
  );
}

export async function fetchSchools(idToken: string) {
  return lmsFetch<{ schools: SchoolDto[] }>("/lms/schools", idToken);
}

export async function createSchool(
  idToken: string,
  body: {
    name: string;
    schoolId?: string;
    adminUid?: string;
    adminEmail?: string;
    adminDisplayName?: string;
  },
) {
  return lmsFetch<{ school: SchoolDto; ready?: string[] }>("/lms/schools", idToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function patchSchoolAdmins(
  idToken: string,
  schoolId: string,
  body: { adminUid?: string; adminUids?: string[]; email?: string; displayName?: string },
) {
  return lmsFetch<{ schoolId: string; adminUids: string[] }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/admins`,
    idToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function appointRoleByEmail(
  idToken: string,
  body: { email: string; userRole?: MeDto["userRole"] },
) {
  return lmsFetch<{ uid: string; email: string; userRole: string }>(
    "/lms/admin/users/role-by-email",
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function putSchoolTrackMentors(
  idToken: string,
  schoolId: string,
  trackId: string,
  uids: string[],
) {
  return lmsFetch<{
    trackId: string;
    mentors: { uid: string; displayName: string; avatarUrl?: string }[];
  }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/tracks/${encodeURIComponent(trackId)}/mentors`,
    idToken,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uids }),
    },
  );
}

export type SchoolApplicationDto = {
  id: string;
  schoolId: string;
  uid: string;
  email: string;
  displayName: string;
  answers: Record<string, string>;
  documentUrls: string[];
  videoUrl: string | null;
  status: string;
  createdAt: number;
  updatedAt: number;
};

export async function fetchSchoolApplications(
  idToken: string,
  schoolId: string,
  status: string = "pending",
) {
  const q = status ? `?status=${encodeURIComponent(status)}` : "";
  return lmsFetch<{ applications: SchoolApplicationDto[] }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/applications${q}`,
    idToken,
  );
}

export async function decideSchoolApplication(
  idToken: string,
  schoolId: string,
  applicationId: string,
  status: "approved" | "rejected",
) {
  return lmsFetch<{ application: SchoolApplicationDto }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/applications/${encodeURIComponent(applicationId)}`,
    idToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    },
  );
}

export async function fetchSchoolMembers(idToken: string, schoolId: string) {
  return lmsFetch<{ members: SchoolMemberDto[] }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/members`,
    idToken,
  );
}

export async function registerSchoolMentor(
  idToken: string,
  schoolId: string,
  body: { email?: string; uid?: string; displayName?: string },
) {
  return lmsFetch<{ member: SchoolMemberDto }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/mentors`,
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function registerSchoolMentee(
  idToken: string,
  schoolId: string,
  body: { email?: string; uid?: string; displayName?: string },
) {
  return lmsFetch<{ member: SchoolMemberDto }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/mentees`,
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function patchSchoolMemberStatus(
  idToken: string,
  schoolId: string,
  uid: string,
  status: "active" | "suspended" | "rejected",
) {
  return lmsFetch<{ member: SchoolMemberDto }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/members/${encodeURIComponent(uid)}/status`,
    idToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    },
  );
}

export type JoinInviteDto = {
  schoolId: string;
  schoolName: string;
  email: string;
  displayName: string;
  role: string;
  status: string;
};

export async function fetchJoinInvite(token: string) {
  return lmsFetch<JoinInviteDto>(
    `/lms/join/${encodeURIComponent(token)}`,
  );
}

export async function acceptJoinInvite(idToken: string, token: string) {
  return lmsFetch<{ membership: SchoolMembershipDto }>(
    `/lms/join/${encodeURIComponent(token)}`,
    idToken,
    { method: "POST" },
  );
}

export async function patchSchoolMemberRole(
  idToken: string,
  schoolId: string,
  uid: string,
  userRole: string,
) {
  return lmsFetch<{ uid: string; userRole: string; schoolId: string }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/members/${encodeURIComponent(uid)}/role`,
    idToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userRole }),
    },
  );
}

export type AdminStatsDto = {
  enrollmentsTotal: number;
  avgTrackPercent: number;
  completions30d: number;
  byTrack: { trackId: string; enrolled: number; avgPercent: number }[];
  schoolId?: string | null;
};

export type SchoolDashboardDto = {
  schoolId: string;
  schoolName: string;
  rosterCount: number;
  mentors: number;
  mentees: number;
  enrollments: number;
  avgCompletion: number;
  avgAssignment?: number;
  byCourse: {
    trackId: string;
    title: string;
    enrolled: number;
    avgPercent: number;
    avgAssignment?: number;
    mentors?: { uid: string; displayName: string; avatarUrl?: string }[];
  }[];
  atRisk: {
    uid: string;
    displayName: string;
    email?: string;
    trackId: string;
    trackPercent: number;
    lastActiveAt: number;
  }[];
  logoUrl: string | null;
  accentColor: string | null;
  /** Mentors available to assign as course trainers. */
  assignableMentors?: {
    uid: string;
    email: string;
    displayName: string;
    photoUrl?: string;
    status?: string;
  }[];
};

export async function fetchAdminStats(idToken: string) {
  return lmsFetch<AdminStatsDto>("/lms/admin/stats", idToken);
}

export async function adminCreateTrack(
  idToken: string,
  body: {
    trackId: string;
    title: string;
    blurb?: string;
    schoolId?: string;
    published?: boolean;
    ideEnabled?: boolean;
  },
) {
  return lmsFetch<{ track: { trackId: string; schoolId?: string; ideEnabled?: boolean } }>(
    "/lms/admin/tracks",
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

/** Course-authoring outline: one authenticated request, never media bytes. */
/** Permanently removes only unused, dependency-free course records. */
export async function adminDeleteUnusedTracks(idToken: string, trackIds: string[]) {
  return lmsFetch<{
    deleted: { trackId: string; mirrorSynced: boolean }[];
    blocked: { trackId: string; reason: string }[];
  }>("/lms/admin/tracks/bulk-delete-unused", idToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trackIds, confirm: "DELETE_UNUSED_TRACKS" }),
  });
}

export async function fetchAdminTrackOutline(idToken: string, trackId: string) {
  return lmsFetch<{
    trackId: string;
    modules: (ModuleDto & { lessons: LessonDto[] })[];
  }>(`/lms/admin/tracks/${encodeURIComponent(trackId)}/outline`, idToken);
}

export async function adminUpdateTrack(
  idToken: string,
  trackId: string,
  body: {
    title?: string;
    blurb?: string;
    published?: boolean;
    programSlug?: string;
    imageUrl?: string;
    ideEnabled?: boolean;
  },
) {
  return lmsFetch<{
    track: {
      trackId: string;
      courseTitle: string;
      published: boolean;
      ideEnabled?: boolean;
    };
  }>(
    `/lms/admin/tracks/${encodeURIComponent(trackId)}`,
    idToken,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function adminCreateModule(
  idToken: string,
  body: {
    moduleId: string;
    trackId: string;
    title: string;
    blurb?: string;
    does?: string;
    releaseAt: number;
    dueAt: number;
  },
) {
  return lmsFetch<{
    module: {
      moduleId: string;
      title: string;
      does: string;
      releaseAt: number;
      dueAt: number;
    };
  }>("/lms/admin/modules", idToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function adminUpdateModule(
  idToken: string,
  moduleId: string,
  body: {
    title?: string;
    blurb?: string;
    does?: string;
    releaseAt?: number;
    dueAt?: number;
    order?: number;
  },
) {
  return lmsFetch<{ module: { moduleId: string } }>(
    `/lms/admin/modules/${encodeURIComponent(moduleId)}`,
    idToken,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function adminDeleteModule(idToken: string, moduleId: string) {
  return lmsFetch<{ deleted: boolean }>(
    `/lms/admin/modules/${encodeURIComponent(moduleId)}`,
    idToken,
    { method: "DELETE" },
  );
}

export async function adminCreateLesson(
  idToken: string,
  body: {
    lessonId: string;
    moduleId: string;
    trackId: string;
    title: string;
    type?: string;
    blurb?: string;
    does?: string;
    hasQuiz?: boolean;
    hasAssignment?: boolean;
    mediaId?: string;
    lab?: {
      language?: string;
      starter?: string;
      stdin?: string;
      expectedStdout?: string | null;
    };
  },
) {
  return lmsFetch<{ lesson: { lessonId: string; type: string } }>(
    "/lms/admin/lessons",
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function adminUpdateLesson(
  idToken: string,
  lessonId: string,
  body: {
    title?: string;
    blurb?: string;
    does?: string;
    type?: string;
    hasQuiz?: boolean;
    releaseAt?: number | null;
    dueAt?: number | null;
    mediaId?: string | null;
    lab?: {
      language?: string;
      starter?: string;
      stdin?: string;
      expectedStdout?: string | null;
    };
  },
) {
  return lmsFetch<{ lesson: { lessonId: string } }>(
    `/lms/admin/lessons/${encodeURIComponent(lessonId)}`,
    idToken,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function adminDeleteLesson(idToken: string, lessonId: string) {
  return lmsFetch<{ deleted: boolean }>(
    `/lms/admin/lessons/${encodeURIComponent(lessonId)}`,
    idToken,
    { method: "DELETE" },
  );
}

export type MediaUploadTicketDto = {
  mediaId: string;
  status: string;
  driver: string;
  bucket: string | null;
  objectKey: string;
  schoolId: string;
  scope: string;
  scopeId: string | null;
  uploadUrl: string;
  method: string;
  headers: Record<string, string>;
  expiresAt: number;
  ttlSeconds: number;
};

export type MediaPlaybackDto = {
  url: string;
  expiresAt: number;
  driver: string;
  ttlSeconds: number;
  mimeType?: string | null;
  durationSec?: number | null;
};

export async function requestMediaUploadUrl(
  idToken: string,
  body: {
    filename: string;
    contentType: string;
    sizeBytes?: number;
    scope?: "track" | "module" | "lesson" | "branding" | "misc";
    scopeId?: string;
    lessonId?: string;
    schoolId?: string;
    durationSeconds?: number;
  },
) {
  return lmsFetch<MediaUploadTicketDto>("/lms/media/upload-url", idToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function finalizeMediaUpload(
  idToken: string,
  mediaId: string,
  body: { durationSeconds?: number } = {},
) {
  return lmsFetch<{
    mediaId: string;
    status: string;
    driver: string;
    sizeBytes: number;
    mimeType: string | null;
    durationSec: number | null;
    lessonId: string | null;
  }>(`/lms/media/${encodeURIComponent(mediaId)}/finalize`, idToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function uploadLmsAttachment(idToken: string, file: File) {
  const ticket = await requestMediaUploadUrl(idToken, { filename: file.name, contentType: file.type || "application/octet-stream", sizeBytes: file.size, scope: "misc" });
  if (!ticket.ok || !ticket.data) throw new Error(ticket.error || "Could not prepare file upload");
  await putToPresignedUrl(ticket.data, file);
  const finalized = await finalizeMediaUpload(idToken, ticket.data.mediaId);
  if (!finalized.ok || !finalized.data) throw new Error(finalized.error || "File upload could not be finalized");
  return { mediaId: ticket.data.mediaId, filename: file.name, mimeType: file.type || "application/octet-stream", sizeBytes: file.size } satisfies LmsAttachmentDto;
}

export async function fetchMediaPlaybackUrl(idToken: string, mediaId: string) {
  return lmsFetch<MediaPlaybackDto>(
    `/lms/media/${encodeURIComponent(mediaId)}/url`,
    idToken,
  );
}

/**
 * Raw PUT straight to the presigned target — the bytes never touch the LMS API.
 * XHR rather than fetch because large lesson video needs a progress signal.
 */
export function putToPresignedUrl(
  ticket: Pick<MediaUploadTicketDto, "uploadUrl" | "method" | "headers">,
  file: Blob,
  onProgress?: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(ticket.method || "PUT", ticket.uploadUrl, true);
    for (const [key, value] of Object.entries(ticket.headers || {})) {
      xhr.setRequestHeader(key, value);
    }
    xhr.upload.onprogress = (event) => {
      if (onProgress && event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Storage rejected upload (HTTP ${xhr.status})`));
    xhr.onerror = () =>
      reject(
        new Error(
          "Upload failed to reach storage — check the bucket CORS policy allows PUT from this origin",
        ),
      );
    xhr.send(file);
  });
}

export async function uploadLessonMedia(
  idToken: string,
  params: { lessonId: string; file: File; onProgress?: (pct: number) => void },
) {
  const ticket = await requestMediaUploadUrl(idToken, {
    filename: params.file.name,
    contentType: params.file.type || "application/octet-stream",
    sizeBytes: params.file.size,
    scope: "lesson",
    scopeId: params.lessonId,
  });
  if (!ticket.ok || !ticket.data) {
    throw new Error(ticket.error || "Could not get an upload URL");
  }
  await putToPresignedUrl(ticket.data, params.file, params.onProgress);
  const finalized = await finalizeMediaUpload(idToken, ticket.data.mediaId);
  if (!finalized.ok || !finalized.data) {
    throw new Error(finalized.error || "Upload could not be finalized");
  }
  return finalized.data;
}

export async function fetchSchoolDashboard(idToken: string, schoolId: string) {
  return lmsFetch<SchoolDashboardDto>(
    `/lms/schools/${encodeURIComponent(schoolId)}/dashboard`,
    idToken,
  );
}

export async function fetchSchoolMoney(idToken: string, schoolId: string) {
  return lmsFetch<{
    schoolId: string;
    currency: string;
    balance: number;
    platformCutBps: number;
    note: string;
    revenueSplit?: { status: string; message: string };
    totals?: {
      currency: string;
      grossMinor: number;
      refundedMinor: number;
      netMinor: number;
      count: number;
    }[];
    recent?: {
      purchaseId: string;
      trackId: string;
      courseTitle: string;
      currency: string;
      amountMinor: number;
      refundedMinor: number;
      status: string;
      provider: string;
      reference: string;
      createdAt: number;
    }[];
  }>(`/lms/schools/${encodeURIComponent(schoolId)}/money`, idToken);
}

export async function fetchSchoolTutorPayouts(idToken: string, schoolId: string) {
  return lmsFetch<{ schoolId: string; tutors: unknown[]; note: string }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/tutor-payouts`,
    idToken,
  );
}

export async function importSchoolRoster(
  idToken: string,
  schoolId: string,
  csv: string,
) {
  return lmsFetch<{ imported: number; errors: { line: number; error: string }[] }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/roster`,
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csv }),
    },
  );
}

export async function patchSchoolBranding(
  idToken: string,
  schoolId: string,
  body: { name?: string; logoUrl?: string; accentColor?: string },
) {
  return lmsFetch<{ school: SchoolDto }>(
    `/lms/schools/${encodeURIComponent(schoolId)}`,
    idToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export type EventReservationCounts = { counts: Record<string, number> };

export type HubEventDto = {
  eventId: string;
  title: string;
  date: number;
  startTime: string;
  endTime: string;
  eventType: string;
  mentorId: string;
  menteeId: string;
  mentorName: string;
  menteeName: string;
  status: number;
  liveStatus?: "scheduled" | "live" | "ended" | null;
  liveAvailability?: "unknown" | "available" | "unavailable" | null;
  description: string | null;
  mode: "physical" | "online";
  location: string;
  meetingLink: string;
  participants?: string[] | null;
  program: string;
  seats: number;
  seatsTaken: number;
  price: string;
  facilitators?: string[];
  isPublic?: boolean;
  audienceScope?: "course" | "school" | "platform" | null;
  schoolId?: string;
  trackId?: string;
  liveNotifiedAt?: number | null;
};

export async function fetchPublicHubEvents(
  idToken?: string | null,
  filter: "upcoming" | "past" | "all" = "upcoming",
) {
  return lmsFetch<{ events: HubEventDto[] }>(
    `/lms/events/public?filter=${encodeURIComponent(filter)}`,
    idToken,
  );
}

export async function patchHubLiveStatus(
  idToken: string,
  eventId: string,
  liveStatus: "scheduled" | "live" | "ended",
  meetingLink?: string,
) {
  return lmsFetch<{ event: HubEventDto }>(
    `/lms/events/${encodeURIComponent(eventId)}/live-status`,
    idToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ liveStatus, ...(meetingLink ? { meetingLink } : {}) }),
    },
  );
}

export async function fetchEventReservationCounts() {
  return lmsFetch<EventReservationCounts>("/lms/events/reservation-counts");
}

export async function reserveEventSeat(
  eventId: string,
  body: {
    fullName: string;
    email: string;
    phone?: string;
    program?: string;
  },
) {
  const res = await lmsFetch<{
    reservationId: string;
    eventId: string;
    seatsTaken: number;
    seatsLeft: number;
    seatsTotal: number;
  }>(`/lms/events/${encodeURIComponent(eventId)}/reserve`, null, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.data) {
    throw new Error(res.error || "Reservation failed");
  }
  return res.data;
}

export type SchoolClassDto = {
  classId: string;
  schoolId: string;
  name: string;
  grade: string;
  stream: string;
  classTeacherUid: string;
  classTeacherName: string;
  academicYear: string;
  status: string;
  learnerCount: number;
  createdAt: number;
  updatedAt: number;
};

export type SchoolClassLearnerDto = {
  uid: string;
  classId: string;
  displayName: string;
  admissionNumber: string;
  kemisUpi: string;
  gender: string;
  dateOfBirth: string;
  specialNeeds: boolean;
  status: string;
  parentName?: string;
  parentPhone?: string;
  parentEmail?: string;
  parentIdNumber?: string;
};

export type ClassRegisterMarkDto = {
  uid: string;
  displayName: string;
  status: "present" | "late" | "absent" | "excused" | null;
  markedBy: string;
  markedAt: number | null;
};

export type ClassRosterPersonDto = {
  uid: string;
  displayName: string;
  role: string;
};

export async function fetchSchoolClasses(idToken: string, schoolId: string) {
  return lmsFetch<{ schoolId: string; canManage: boolean; classes: SchoolClassDto[] }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/classes`,
    idToken,
  );
}

export async function createSchoolClass(
  idToken: string,
  schoolId: string,
  body: {
    name?: string;
    grade: string;
    stream?: string;
    classTeacherUid?: string;
    academicYear?: string;
  },
) {
  return lmsFetch<{ class: SchoolClassDto }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/classes`,
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function fetchSchoolClass(
  idToken: string,
  schoolId: string,
  classId: string,
) {
  return lmsFetch<{
    class: SchoolClassDto;
    canManage: boolean;
    learners: SchoolClassLearnerDto[];
  }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/classes/${encodeURIComponent(classId)}`,
    idToken,
  );
}

export async function patchSchoolClass(
  idToken: string,
  schoolId: string,
  classId: string,
  body: Partial<{
    name: string;
    grade: string;
    stream: string;
    classTeacherUid: string;
    academicYear: string;
    status: "active" | "archived";
  }>,
) {
  return lmsFetch<{ class: SchoolClassDto }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/classes/${encodeURIComponent(classId)}`,
    idToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function addSchoolClassLearner(
  idToken: string,
  schoolId: string,
  classId: string,
  body: {
    uid: string;
    admissionNumber?: string;
    kemisUpi?: string;
    gender?: string;
    dateOfBirth?: string;
    specialNeeds?: boolean;
    parentName?: string;
    parentPhone?: string;
    parentEmail?: string;
    parentIdNumber?: string;
  },
) {
  return lmsFetch<{
    class: SchoolClassDto;
    canManage: boolean;
    learners: SchoolClassLearnerDto[];
  }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/classes/${encodeURIComponent(classId)}/learners`,
    idToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function patchSchoolClassLearner(
  idToken: string,
  schoolId: string,
  classId: string,
  uid: string,
  body: Partial<{
    admissionNumber: string;
    kemisUpi: string;
    gender: string;
    dateOfBirth: string;
    specialNeeds: boolean;
    parentName: string;
    parentPhone: string;
    parentEmail: string;
    parentIdNumber: string;
    status: "active" | "transferred";
  }>,
) {
  return lmsFetch<{
    class: SchoolClassDto;
    canManage: boolean;
    learners: SchoolClassLearnerDto[];
  }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/classes/${encodeURIComponent(classId)}/learners/${encodeURIComponent(uid)}`,
    idToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function fetchSchoolClassRegister(
  idToken: string,
  schoolId: string,
  classId: string,
  day: string,
) {
  return lmsFetch<{
    class: SchoolClassDto;
    day: string;
    canMark: boolean;
    marks: ClassRegisterMarkDto[];
    totals: {
      present: number;
      late: number;
      absent: number;
      excused: number;
      unmarked: number;
    };
  }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/classes/${encodeURIComponent(classId)}/register?day=${encodeURIComponent(day)}`,
    idToken,
  );
}

export async function putSchoolClassRegister(
  idToken: string,
  schoolId: string,
  classId: string,
  body: { day: string; marks: { uid: string; status: string }[] },
) {
  return lmsFetch<{
    class: SchoolClassDto;
    day: string;
    canMark: boolean;
    marks: ClassRegisterMarkDto[];
    totals: {
      present: number;
      late: number;
      absent: number;
      excused: number;
      unmarked: number;
    };
  }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/classes/${encodeURIComponent(classId)}/register`,
    idToken,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function fetchClassRosterOptions(idToken: string, schoolId: string) {
  return lmsFetch<{
    schoolId: string;
    mentees: ClassRosterPersonDto[];
    teachers: ClassRosterPersonDto[];
  }>(
    `/lms/schools/${encodeURIComponent(schoolId)}/class-roster-options`,
    idToken,
  );
}
