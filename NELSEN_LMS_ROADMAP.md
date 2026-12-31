# Nelsen Savannah — LMS Implementation Roadmap

School management, CBC classroom records, the in-app assistant, and visual dashboards are planned in [`SCHOOL_CBC_ROADMAP.md`](./SCHOOL_CBC_ROADMAP.md). That file is research only until implementation is requested.

## NEXT-AGENT HANDOFF (read this first)

**Owner preferences:** Arch + neovim + tmux, self-hosted Debian server. Be brief and direct. Deliver work as **sequential `git apply` patch files**, each buildable and testable, with a stated verification command. Do not claim anything Android is working: this environment had **no Android SDK**, so every Android change below is **uncompiled and untested on a device**. API changes are covered by `node --test` scripts and all passed locally.

**Patch history (confirm what is actually applied with `git log` / `git status`; do not assume):**
1. Chat notification retry (API) + Android copy ("Community", "Book mentor", logout icon).
2. `Chatroom.listTitle()` (group filter shows group name), Home greeting.
3. `GET /lms/me/school-directory` + `firestore.rules.draft`.
4. Hide never-messaged direct chats, new-chat picker search, offline send guard (`Utils/Connectivity.java`).
5. Single chat filter menu (old button bar hidden, not deleted), Edit Profile "Saving…" state.

**Step 0 — verify before building anything new:**
```
cd android && ./gradlew assembleDebug          # fix compile errors from patches 1-5 FIRST
cd ../api && npm ci && for f in scripts/test-*.mjs; do node --test $f; done   # (test-role-source-guard.mjs: run with plain node)
cd ../web && npm ci && npm run build
```
Most likely Android compile spots: `ChatFragment.showNewChatPicker` (picker search, `loadEnrolledTutors` signature), `HomeFragment` greeting (`view` capture in the user observer), `EditProfileActivity.setSaving`, `ChatFragment` filter popup.

**Rules for the next agent**
- One concern per patch. After each: run the verification command, regenerate an incremental patch, and prove the chain applies on a clean checkout (`git worktree add` + `git apply` each patch in order).
- Never edit Firestore/RTDB rules in the repo and imply they are deployed. `firestore.rules.draft` is **unreviewed and undeployed**; diff against the live console first.
- Do not auto-promote roles or touch role storage (see README "Where roles are stored").
- Keep web history intact (web is connected to Lovable; see `web/AGENTS.md`).

### Work queue (in this order)

**A. Chat-tab unread badge (R2-1 remainder) — done in code, device QA pending**
`MainActivity` starts `ChatUnreadTracker` and shows `navChatBadge`. Keep the notes below as the implementation record.
- Data already exists: `Chatroom.unreadCount: Map<uid,Int>` (`data/Model/DataClass.kt`). Sender increments `unreadCount.<receiverId>` in `data/Repository/ChatRepository.kt` (~line 236 direct, ~246 group); `resetUnread` zeroes it when a room opens (~line 169).
- Missing: an app-wide total. `ChatFragment` only sees paged rooms, so it cannot own the badge.
- Approach: in `MainActivity`, attach a Firestore snapshot listener on `chatRooms` where `userIds` array-contains uid (same query shape as `FirebaseRemoteDataSource.getChatRoomsFlow`), sum `unreadCount[uid]`, remove the listener in `onDestroy`/sign-out. Reuse the system/announcement filter used by the list. Wrap `navChatIcon` in a `FrameLayout` in `res/layout/activity_main.xml` and add a small badge `TextView` (show "99+" cap, hide at 0).
- Risks: reads grow with room count (acceptable; only changed docs bill after the first snapshot); counters can drift because the **sender's app writes the receiver's counter**. Longer-term fix: increment server-side (API already fans out chat notifications in `api/src/controllers/chatController.js`).
- Test: manual two-account; add a pure-Kotlin unit test for the summing helper (extract it so it needs no Firebase).

**B. Chat list header: search + ⋮ next to "Messages" (R2-8 polish)**
- "Messages" is rendered by `MainActivity` top bar (`homeTopTitle`, set from `R.string.topbar_messages`, ~line 416). The search and ⋮ buttons live in the fragment's own row `chatListToolbar` (`res/layout/fragment_chat.xml` and `layout-sw600dp`), so they appear on a second line.
- Approach: when the Chat tab is active, show search and ⋮ in the `MainActivity` top bar (right side) and hide `chatListToolbar`; forward clicks to `ChatFragment` (it already owns `etSearch` toggle and the ⋮ `PopupMenu` at ~lines 240-266). Keep fragment code as the single owner of behavior; expose two public methods like `showNewChatPicker()` already does.

**C. Telegram-style attachment sheet (R2-5) — C1 done in code, C2 pending**
`ChatFragment.showAttachmentChooser()` opens `sheet_chat_attachments`. Gallery uses `PickMultipleVisualMedia`. Still open: inline recent photos, preview before send, and per-item progress.
- Today: `ChatFragment.showAttachmentChooser()` (~line 787) is a `MaterialAlertDialogBuilder` list with launchers `imagePicker`, `videoPicker`, `documentPicker` and `pendingMediaType`; send paths are `sendPickedMedia` / `sendPickedImage` (~lines 793-816). Manifest already has `CAMERA` and a `FileProvider`.
- Step C1 (do first): replace the dialog with a `BottomSheetDialog` icon grid (Gallery, Camera, Video, Audio, Document) calling the existing launchers. Camera: `ActivityResultContracts.TakePicture` into a `FileProvider` URI. Multi-select: `PickMultipleVisualMedia` (system photo picker, no storage permission) then loop the existing send path with a "Send (N)" count.
- Step C2 (only after C1 works on a device): inline recent-photos grid via `MediaStore` (needs `READ_MEDIA_IMAGES`/`READ_MEDIA_VIDEO` on Android 13+, `READ_EXTERNAL_STORAGE` below), preview screen, per-item upload progress.

**D. Message reactions (new; Firestore rules change required)**
- Library choice: use Google's `androidx.emoji2:emoji2-emojipicker` for the full picker (check the current release/version before pinning) and a **custom** quick-reaction row (👍 ❤️ 😂 😮 😢 🙏) with a "+" opening the picker, shown on long-press of a bubble (long-press currently starts `ensureActionMode()` ~line 1038; add reactions to that flow rather than a second gesture). Avoid unmaintained third-party "reaction popup" libraries.
- Data model: `reactions: Map<uid, emoji>` on the message doc (one reaction per user; tapping the same emoji again removes it). Write with a field path: `update("reactions.$uid", emoji)` / `FieldValue.delete()`.
- **Local cache:** messages are mirrored in Room (`ChatMessageEntity`, `DataBase/AppDatabase.kt`). Adding a field needs a **Room migration** (or storing reactions as a JSON string column); do not bump the schema without a tested migration.
- Rules (draft file): currently a message can only be updated by its sender. Add: any room member may update a message **only** if `request.resource.data.diff(resource.data).affectedKeys().hasOnly(['reactions'])` and the only changed key inside `reactions` is their own uid. Test with the Firebase emulator + `@firebase/rules-unit-testing` (not runnable in the authoring sandbox).
- UI: chips under the bubble with counts, your own highlighted; long-press chip lists who reacted (resolve names via `userNames` on the room).
- Optional later: notify the message author (reuse the claim/retry service, new `type: "reaction"`).
- Tests: pure unit test for the toggle/reduce logic; rules test file; manual two-device check.

**E. Read ticks (R2-2) — do after D (shares the rules change)**
- Spec in `android/UI_ROADMAP.md` R2-2: sent = grey tick, delivered = double grey, read = double blue. **Open owner question:** one grey tick for "sent" or none.
- Prefer room-level `lastReadAt: Map<uid, Timestamp>` over per-message `readBy` (far fewer writes). Write own marker when the room is visible; each bubble compares its timestamp to the other members' markers (direct: other user; group: show blue only when all members read, or skip ticks in groups initially).
- "Delivered" cannot be derived from Firestore alone; either skip the double-grey state or add a delivered marker written by the recipient's app when the room doc arrives.
- Rules: a participant may write only their own `lastReadAt.<uid>`.

**F. New-chat picker backed by the school directory (R2-3)**
- Done in code: `GET /lms/me/school-directory?q=&schoolId=&limit=` and the Android picker now list active school members. School members can message each other without a mentor-booking gate. Device QA is still needed.

**G. Remaining UI roadmap items** — see `android/UI_ROADMAP.md`: R2-4 (group members screen, @mentions, group photo/pin; needs rules), R2-6, R2-7, R2-9 (profile), R2-10 (booking calendar), R2-11 (loading states; booking confirm submit is not a single call site), R2-12 (offline caching beyond the existing banner), R2-13, R2-14.

### Audit still TO DO (not performed yet — do not assume anything below is verified)
1. **Live streaming (YouTube-based).** Read in this order: `README.md` "Live learning", `LIVE_ACCEPTANCE_CHECKLIST.md`, `api/src/services/lmsYouTubeLiveSync.js`, `lmsLiveStatusSql.js`, `lmsLiveChatSql.js`, `lmsLiveRecipientQueries.js`, Android `GoLiveActivity.kt` + `Service/LiveProjectionService.kt`, web `src/routes/live.$eventId.tsx` and `components/lms/YouTubeConnectionPanel.tsx`. Look for: polling cost and interval (host chat polls every ~5s), reconnect/retry exhaustion paths, ended-session resurrection, scope leaks in `live-state`, attendance heartbeat load, FCM no-token cases. Real-device acceptance (checklist) has **never been executed**.
2. **Web parity.** Web already has a viewer route (`live.$eventId.tsx`) and YouTube connection panel; **hosting from web is not implemented** (roadmap lists "Web live relay"). Options to evaluate, each with cost/complexity: (a) web "Go live" form that creates the broadcast and shows RTMPS URL + stream key for OBS (smallest), (b) browser capture → server relay → RTMPS (needs a media server; largest), (c) keep Android as the only host and make web viewer/chat/attendance fully equal. Also compare chat features web vs Android (web has no chat inbox route; only `groups.$groupId.tsx`).
3. **Bugs/perf sweep:** N+1 queries in `lmsController.js`, missing Firestore/RTDB indexes (`.indexOn` timestamps), Redis cache coverage, the PostgreSQL concurrency guard for chat sends (listed open), chat notification 2-minute retry window, paging source ignoring lastMessage order (ordering is client-side in the flow but not in `getChatRoomsPagingSource`).
4. **Role-aware app.** Produce a matrix (Mentee / Mentor / SchoolAdmin / SuperAdmin × Android / Web / API) of what each role can see and do, and mark gaps. Use README "Roles and their scopes" as the source of truth.

### Documentation consolidation (requested, NOT done yet)
Goal: one canonical `README.md` (what exists, how to run, how it works) and one `ROADMAP.md` (everything open, grouped by area, with a role matrix and per-item owner decision). Plan: inventory every `[ ]` in `NELSEN_LMS_ROADMAP.md`, `LMS_ROADMAP.md`, `android/UI_ROADMAP.md`, `IMPLEMENTATION_README_BENCHMARK.md`, `LIVE_ACCEPTANCE_CHECKLIST.md`; dedupe; move finished history to `docs/archive/` (do not delete). Do this **after** the Step 0 builds pass, so the roadmap reflects reality.


## November 24 follow-up — chat notification retry and Android copy

- [x] `POST /chat/message`: per-message claim state (`processing`/`partial`/`complete`/`failed`), `deliveredTo`, attempt cap (5) and 60s lease; a retry after partial fanout failure re-sends only to undelivered recipients and re-applies the suspended-member filter.
- [x] Response reports `retryable` when some recipients failed; legacy claim docs (no status) are treated as complete, so nothing is re-sent.
- [x] Add `api/scripts/test-chat-notification-claim.mjs` (5 tests, passing locally) and an API CI step.
- [x] Android: user-facing "Groups" → "Community" (en/fr strings, bottom menu, chat filter, create sheet); "Book now" → "Book mentor"; icon on Settings logout row (R2-8 partial).
- [x] `GET /lms/me/school-directory`: active-members-only school directory scoped to the caller's active schools, search with literal `%`/`_`, limit clamp, no emails; `api/scripts/test-school-directory.mjs` + CI step.
- [x] Android new-chat picker loads `GET /lms/me/school-directory` for every role, so school members can message each other. Device QA is still needed.
- [x] `firestore.rules.draft` added for review (not deployed; not verified against live rules).
- [x] Android (R2-1/R2-12 partial): never-messaged direct chats are hidden from the list (`Chatroom.hasListActivity()`; groups/AI/school rooms still list); new-chat picker has a name search; chat send is blocked with a toast while offline (`Utils/Connectivity`). The global offline banner already existed (`NetworkStatusBanner`).
- [x] Android: single chat filter menu (All/Direct/Community in the ⋮ menu; old button bar hidden, not deleted); Edit Profile Save shows "Saving…" and is disabled while the request runs.
- [ ] Not done: chat-tab unread badge (needs a live unread count source plus a nav layout change); loading state on booking confirm (submit path is not a single call site); chat send spinner.
- [ ] Confirm API CI passes on the PR head; Android build and device check of the copy/icon changes.
- [ ] Android client auto-retry for `retryable: true`; retry still needs the original message within the 2-minute recent-message window.
- [x] Home greeting "Hello, {first name}" (R2-8); chat filter/search shows group name instead of sender's (R2-1 group bug) via `Chatroom.listTitle()`.
- [ ] R2-8 remainder: confirm the contextual bottom-bar create FAB on Home (the Home speed-dial is already hidden in code). R2-1 remainder: hide never-messaged direct chats, single filter menu, picker search, chat-tab unread badge.

## Live end-to-end acceptance follow-up

- [x] Add a reproducible two-device acceptance checklist covering host/viewer network handover, FCM recipients, PiP, screen share, chat, attendance, lifecycle, OAuth and provider termination: [LIVE_ACCEPTANCE_CHECKLIST.md](./LIVE_ACCEPTANCE_CHECKLIST.md).
- [x] Require a nonempty authenticated requester for attendance-roster access.
- [x] Android host no longer treats every HTTP 409 from Hub status updates as a provider-ended broadcast; only an explicit ended-session response triggers the terminal studio dialog.
- [ ] Execute the acceptance matrix on staging devices and resolve any failures before release; checklist creation is not verification.


## Live reliability and scope — PR #81

- [x] Revoke a school live-event host's event mutation permission when the host loses active membership or switches away from the owning school; add regression coverage.
- [x] Cap attendance watch credit by server-observed heartbeat elapsed time; do not count disconnected gaps as viewing.
- [ ] Validate real host/viewer reconnect, FCM fan-out, chat, attendance, PiP, screen share, scheduled transitions and replay on staging devices.


## Invitation-token security — PR #81

- [x] Reject invite claims with missing UID, missing invited email, missing authenticated email, or mismatched emails.
- [x] Require pending invitation status and guard claim SQL against another account taking a token, with SQLite behavioral coverage in API CI.
- [x] Reject a zero-row conditional claim (HTTP 409), including a concurrent claim by the same UID, rather than treating a raced already-active invitation as new success.
- [ ] Verify actual Firebase-authenticated invite claim/acceptance and duplicate requests against staging before release.

## Invitation and activation role consistency — PR #81

- [x] Bound email invites (new/existing memberships) and token/automatic invite claims now project the selected school's assigned role to the legacy global mirror, including Mentee downgrades, without demoting platform SuperAdmin.
- [x] Add source-level CI assertions for the invitation/claim synchronization paths.
- [ ] Validate invite acceptance, role downgrade, multi-school switching, stale/mismatched emails and suspended-member scenarios with integration tests and actual accounts. Source guards do not replace behavior tests.

## Membership suspension role reconciliation — PR #81

- [x] On a school-member status change, reconcile legacy global role from the current/other active school memberships instead of unconditionally demoting a member to Mentee when one school suspends them.
- [x] Add a CI source guard against unconditional global demotion; preserve per-school membership authorization.
- [ ] Run an end-to-end multi-school test where an active Mentor at School B is suspended at School A, then switches school on Android and Web.
- [ ] Audit remaining invitation/activation paths for global-role display parity and ensure role sync failures are handled explicitly.

## Single-action school role assignment — PR #81

- [x] School membership-role assignment now updates the active selected-school membership row and synchronizes the legacy global role, rather than updating only `roles` and leaving `school_memberships` stale.
- [x] The assignment returns `activeSchoolRole`, requires an active membership and preserves platform SuperAdmin. Other schools' memberships are not mutated.
- [x] Source-level API CI guard added for the school/global role write consistency.
- [ ] Run final-head CI and real two-school device/account tests. Existing invite, suspension and platform-admin pathways still need an end-to-end consistency audit.

## October 24 README benchmark and school-role follow-up — PR #81

This follow-up is on the existing `fix/live-followup-stability` branch
**after PR #80 was merged**. The benchmark distinguishes shipped code, CI
checks, and real-device/server acceptance. See
[`IMPLEMENTATION_README_BENCHMARK.md`](./IMPLEMENTATION_README_BENCHMARK.md).

- [x] Cross-check root, Android, web and API READMEs against merged implementation; correct case-normalization, RTDB global role vs active-school membership, live routes and build/setup instructions.
- [x] In Android, show staff UI only for the signed-in Firebase UID after verifying `role` and `activeSchoolRole` from `GET /lms/me`; never use a device-wide cached `USER_ROLE` to infer school privileges.
- [x] Default to Mentee UI while rechecking role on return from school selection/account switching; reject a late API response that belongs to a different Firebase UID.
- [x] Add pure-Java tests for Mentee at one school vs SchoolAdmin at another, Mentor, pending/unknown and platform SuperAdmin; use a non-publishing CI workflow.
- [x] Replace legacy `GET /lms/events` and `GET /lms/events/:eventId` 501 stubs with the existing scoped Hub event handlers; retain their audience authorization.
- [ ] Real device: test a UID that is SchoolAdmin in School A and Mentee in School B, including offline/resume, logout, a second account using the same phone, staff FABs and deep links.
- [x] Harden `GET /lms/me` so primary LMS `roles` is authoritative; RTDB cannot promote a signed-in user's global role, and primary-down RTDB fallback is Mentee-only. Added API CI source regression guard.
- [x] Fix learning access so an active membership with missing school role defaults to Mentee instead of inheriting global Mentor/SchoolAdmin; regression guard added.
- [ ] Audit/deploy Firebase RTDB write rules for `roles/{uid}` and other legacy role writers (not changed by API source patch). Do not auto-promote school membership records.
- [ ] Validate scoped event list/detail and reservation compatibility with real school/course accounts.
- [x] PR #81 head `05d3c7e`: API, Web CI, Android CI and Android Role Tests all passed (October 24, 2026). **Do not merge/deploy without owner approval.**


## October 19 follow-up — live security, school roles and stream recovery

Implemented in **merged PR #80**; remaining field validation is tracked in PR #81 and the release acceptance checklist.
APK installation, signing, and release publishing remain **out of scope**.

- [x] Only an event's owner, platform SuperAdmin, or currently authorized SchoolAdmin can delete Hub events or change live status. Prevent deleting an active broadcast before it ends; check mutations in the service, not merely the global-role router.
- [x] Return current authorized watch link in live-state, count attendees with a SQL aggregate, and let Android refresh its embedded viewer when scheduled/unavailable sessions become playable. Validate embedded video IDs before loading HTML.
- [x] Detect upstream-terminal status (HTTP 409) in the Android host and stop misleading RTMPS reconnection attempts for ended sessions; provide clear instructions to start a new session.
- [x] Keep Android live external-player wording provider-neutral; reduce sensitive FCM recipient/message logging to aggregate counts.
- [x] Add server-side chat cooldown/duplicate INSERT guard to prevent simultaneous SQLite sends from bypassing the pre-send check, plus SQLite regression tests.
- [x] Enforce school-specific **active membership roles** for staff hosting, course viewers, attendance rosters, event updates/deletion and notification recipients. Missing, pending and inactive membership roles default to Mentee; only a global SuperAdmin is platform-wide.
- [x] Return `activeSchoolRole` independently from `userRole` in the LMS me and active-school APIs. Android course controls and MainActivity refresh that UID-specific active-school role so a SchoolAdmin at School A does not show staff controls at School B.
- [x] Explicit SuperAdmin role changes via the LMS admin API synchronize **only the user's selected active school membership** (and only when already active), never all school memberships or a pending application; add regression tests.
- [ ] Audit historical `school_memberships.role` values for mentors/admins promoted via legacy Firebase/RTDB flows. Do not auto-elevate membership roles from a global role in another school; use authorized administrator role assignment for remediation.
- [ ] Validate the school switch UX for a single UID holding Mentor at School A and Mentee at School B on a real Android device, including logout/account switch, offline mode, FAB/navigation and background FCM events.
- [ ] Production PostgreSQL concurrency guard for simultaneous chat sends (SQLite single-statement guard is tested; a future PostgreSQL migration needs explicit transactional sender locking).
- [ ] Run two-account host/viewer stability QA before approving production rollout, including real Wi-Fi/mobile-data handovers and upstream-ended broadcasts.

## Live stability, notifications and school-scope hardening — October 17, 2026

These changes landed in **merged PR #80**; the current follow-up is PR #81. The
Android APK installation/update pipeline is **out of scope** by request.

- [x] Add bounded RootEncoder RTMPS socket reconnects after transient failures, plus a manual reconnect fallback. Cover unexpected `onDisconnect` callbacks even if `onConnectionFailed` never fires; avoid double reconnect if both fire.
- [x] Do not end a live Hub session just because the Android host Activity is destroyed by OS lifecycle/PiP/configuration. End only on confirmed host action or observed upstream end.
- [x] Avoid stale disconnect callbacks changing host status after reconnect; suppress reconnect prompts in PiP and ignore callbacks after host destruction.
- [x] Prevent concurrent provider/host updates from downgrading live status or resurrecting ended sessions, and prohibit notification claims after end.
- [x] Bind course lives to the course's canonical school; reject mismatched IDs and require active-school staff scope. Mentors host only assigned course lives; SchoolAdmin may host within their active school.
- [x] Scope school/course notification recipient queries to active membership, active school and valid course enrollment/mentoring. Avoid verbose recipient UID lists in fanout logs.
- [x] Do not let missing legacy sender profiles block live-start push notifications when a complete title/body is supplied.
- [x] Add automated live-state SQL, school recipient, cross-school ownership and staff-role tests to API CI.
- [x] Make Android learner live chat independently scrollable with new-message auto-follow only when already near the bottom; keep attendance/stats polling alive while the viewer remains visible in PiP.
- [x] Do not send live attendance heartbeats for scheduled, ended, or unavailable streams; send viewer leave only once when finishing.
- [x] Add access-controlled cursor pagination for live-chat history beyond 50 messages, with same-timestamp ordering, multi-page API tests and Android **Load earlier messages** for host and viewer. Preserve scroll position and merge live polling with history without duplicates.
- [x] Deduplicate and cap server-recorded watched seconds based on elapsed time between attendance heartbeats, including retries/out-of-order requests; regression-tested.
- [x] Initialize live tables and event/time indexes once per API worker, not on every five-second poll, to avoid rewriting sql.js SQLite repeatedly.
- [x] Include authoritative scheduled/live/ended status in live-state polling; Android viewer updates status, disables chat after end, and only counts attendees once the stream is live.
- [x] Fail closed for pre-audience-scope legacy live events: require authentication, infer recorded school/course only, and preserve host/admin access to private live sessions without exposing them broadly.

- [ ] Verify live-chat pagination on production SQLite and PostgreSQL, and during a high-volume session on two Android devices.
- [ ] **Final CI:** API, Android build on the same PR head (including unit/smoke checks); merge only after manual approval.
- [ ] **Real-device live validation:** test host losing Wi-Fi then mobile reconnect, connection retry exhaustion, manual reconnect, PiP/background transitions and deliberate End Live; check provider analytics for uninterrupted live identity.
  - Device A (SchoolAdmin host): broadcast a school-scoped session, keep it running for at least 5 minutes; switch from Wi-Fi to mobile data and back; confirm retry/status UI, camera/screen-share restoration and that the same Nelsen Hub event remains active.
  - Device B (enrolled Mentee): join during live, enter PiP for at least a minute, return and send over 60 chat messages across both devices; load older chat pages and verify no duplicates or forced jump while scrolled upward.
  - End session from Device A. Device B should change to replay/ended, stop attendance heartbeats and disable new chat. Confirm provider actually marks the broadcast ended rather than assuming API success.
  - Change Device B to an unrelated school; course/school lives, chat history and FCM recipients should not cross that boundary. Repeat with a pending school applicant and a mentor unassigned to the course.
  - During a failed host reconnect, capture `adb logcat -v time -s NelsenLive AndroidRuntime`; correlate with API logs `[youtube-live-sync]`, `[live-notify]` and `[live-attendance]` and provider dashboard timestamps. Never paste stream keys into logs or issues.

- [ ] **Real-account permissions:** SchoolAdmin and Mentor on two schools, pending/not-active members, course enrollments, active-school switch and FCM delivery. Validate database membership migration for upgraded mentor profiles.
- [ ] **Production setup:** verify channel connection, notification token presence and Firebase Notification timestamp index; inspect RTMPS/encoder logs when a device still stops mid-stream.
- [ ] **Longer-term resilience:** move camera broadcaster to a dedicated foreground lifecycle service if Android process loss and multi-task broadcasting must survive host Activity recreation.
- [ ] **Other roadmap work:** tablet/adaptive UI QA, selective offline materials, safe archiving of non-empty courses, chat attachments/voice notes, Web live relay, PostgreSQL migration.


## October 11 follow-up — safety and authoring changes

- [x] Added per-school protected bulk authoring outline for mentors/admins. Web editor uses the single request and falls back to legacy module requests during rollout.
- [x] Corrected invite-token migration order and added a clean SQLite initialization test.
- [x] Android now distinguishes rejected school membership applications from pending ones, and offers reapplication where allowed.
- [x] PostgreSQL-configured startup fails closed if the server is unavailable, rather than presenting a new SQLite catalog. A missing SQLite file with retained backups also fails closed; regression tests added.
- [x] School admins can multi-select **unused empty courses** for guarded permanent deletion with explicit partial-success reporting. Existing enrollments, lessons, media, mentors, transactions and related LMS data block deletion.
- [ ] Full deletion/archival design for populated courses: plan safe reversible deletion/transactional cleanup, retention rules, dependent records and rollback before enabling broad destructive deletion.
- [ ] Validate all of the above on final PR CI and real devices; no production deployment or merge before manual review.

## Android bottom navigation glass — requested refinement (October 11, 2026)

- [x] Change the bottom navigation hierarchy to **BlurView (outer) → CardView (inner) → tab row**, rather than CardView → BlurView. Apply it consistently to `activity_main.xml` and both `main_bottom_bar.xml` resource variants.
- [x] Preserve a **22dp rounded clipped blur region**, no rectangular blur bleed, accessible tab hit targets, and a separately opaque FAB (do not blur the FAB).
- [x] Bottom navigation rounded glass/blur appearance fixed (user-confirmed); implementation uses BlurView outer, transparent CardView inner, clipped 22dp background in phone and `sw600dp` bottom-bar XML. Do not reopen the blur styling task.
- [ ] Separate release QA: verify tab hit targets/selection, gesture insets, font scaling and performance across devices; this is **not** a pending blur implementation.

## Single integration PR #78 — learner UI, catalog latency and production hardening (October 11, 2026)

The implementation is consolidated on `feat/learner-platform-roadmap` in **one draft PR**. Do not open a new PR per small fix or auto-merge. A checked box below means the **code is implemented**, not that real-device or VPS validation was performed.

- [x] Android learner coursework inbox: visible entry point, assignment prompts, late submissions, text responses, submission history, status, score and mentor feedback.
- [x] Android video/reader UX: 16:9 inline video with mute/fullscreen, taller PDF reader viewport, lesson sheet remains scrollable.
- [x] Android link continuation: persist verified canonical HTTPS links through onboarding, login, verification and PIN; route cold and warm intents.
- [x] Web fallback for canonical live links with matching event/replay anchor and provider-neutral live copy.
- [x] Course syllabus batch endpoint `GET /lms/tracks/:trackId/lessons` with learning-access guard; web course page uses one request instead of N module requests, with fallback for older servers.
- [x] Redis catalog base caching: shared public school directory and per-school published track metadata; short TTL, versioned invalidation after CMS, mentor, school and pricing writes, safe DB fallback, no shared learner-specific progress/likes/roles.
- [x] SQL.js persistence: replace direct overwrite with atomic fsync + rename.
- [x] Pre-deploy SQLite snapshots and post-deploy row-count/integrity guard wired into API, manual and self-hosted deploy flows.
- [x] API Redis mock-protocol test and SQLite backup/loss tests in CI; operator configuration and recovery documented.
- [ ] **CI exit criterion:** final PR HEAD passes API, Web and Android CI after the last commit (previous runs cancelled by further commits do not count).
- [ ] **Physical Android QA:** phone/tablet, orientation, IME, video mute/fullscreen, PDFs, assignment submit/feedback, expired lesson, offline/reconnection and all deep links.
- [ ] **Live two-account regression:** school/course/platform scopes, join/leave attendance, live chat, screen-share, camera toggle, PiP, notifications (including no-token cases), ended/replay transitions.
- [ ] **Production operations:** configure/test Redis on VPS, ensure backups are copied off-host, test safe restore, check Firebase `.indexOn` timestamps and 13+ notification permission/token registration.
- [ ] **Release acceptance:** verify App Links on a real device and web fallbacks, check API enrollment/school gate, and obtain manual merge approval.


## Live follow-up stability — October 9, 2026

Changes are tracked separately from end-to-end verification. **Do not mark a task complete until CI and required on-device scenarios have passed.**

- [ ] Attendance lifecycle: server accepts heartbeat and explicit leave; logs join/rejoin/leave transitions; Android continues heartbeat in PiP and avoids counting an initial unwatched 15 seconds. **Implemented on branch; Android/device verification pending.**
- [ ] Attendance permissions: host-only identifiable attendee history; public live-state now returns counts without identities. Verify SchoolAdmin school boundaries and audience access with tests. **Server guard added; authorization tests pending.**
- [ ] Chat: enforce live-only sending, 500-character limit and per-user cooldown/duplicate checks; Android prevents repeat tapping and displays send failures. **Implemented; host-to-viewer/device tests pending.**
- [ ] Host attendance UI: compact active/unique count and scrollable viewer history implemented; device verification and authorization regression tests pending.
- [ ] Host chat UX: scrollable message list and composer implemented with five-second polling; real-time push delivery and two-account tests pending.
- [ ] MediaProjection: duplicate consent requests guarded and projection token acquisition deferred until foreground service is ready; Android 14+ behavior, protected-media warning, camera/screen recovery, audio and PiP require device verification.
- [ ] Notifications: live notification deep link now uses event ID even when provider URL is absent; verify Android 13+ permission, channels, token rotation, foreground/background/killed delivery, in-app history and RTDB timestamp indexing.
- [ ] Status synchronization: API now rejects attempts to resurrect an ended session via stale status updates; verify provider polling interval, transition-to-notification latency and once-only scheduled → live → ended dispatch.
- [ ] CI: Android + API green **on the new PR head** after changes.
- [ ] Real Android device, two accounts: verify live join/leave, viewer counts, chat both ways, notification receipt/click, PiP, screen sharing and recovery.

- [x] Live host controls use vector/SVG icons (mic, camera, flip, screen share, share, end) rather than emoji/text-heavy controls.
- [x] Host live feedback polls school-channel telemetry for concurrent viewers and recent live chat while broadcasting.
- [x] Authenticated live attendance records join identity + watch heartbeats; host/admin attendance summary reports unique attendees and watch duration.
- [x] School live channels are school-owned: SchoolAdmin connects the school's channel; mentors reuse that connection; no platform-channel fallback for school lives.
- [ ] Enrich ended-live summaries with processed provider analytics after its 48–72 hour reporting delay; immediate summaries use Nelsen attendance.

- [x] Live notification join path hardened: authenticated Android startup reconciles the current FCM token, course-live fanout includes enrolled learners + assigned mentors, high-priority data messages use the app's direct live PendingIntent in foreground/background, and tapping a live alert opens the live viewer.

This file is the working implementation plan for the Nelsen Savannah LMS across Web and Android.

## Release-Day Priority — October 29, 2026

Deadline: **today**. Finish and validate critical role, messaging, learning, and release paths before lower-priority polish.

### Group chat mentions and chat discovery

- [ ] Support WhatsApp-style **@name** mentions in group chat: member suggestions while typing, selectable user identity (UID), visible mention styling, and notification/deep link to the message for the mentioned member.
- [ ] Restrict mention suggestions to users eligible to participate in that group; handle duplicate display names and deleted/removed members.
- [ ] In **Create chat**, mentors can discover **all mentors** they are permitted to message, plus **mentees enrolled in courses assigned to that mentor**.
- [ ] Enforce the same discovery and chat-creation scope on the API/Firestore security side, not only in the Android UI; avoid leaking unrelated mentees.
- [ ] Verify Android and Web message rendering, notification delivery, unread counts, and group-chat mention navigation.

### Mentor-created course group chats (not Communities)

- [ ] Let an authorized Mentor create a **group chat** in the existing messaging system (`chatRooms`) for a course they are assigned to; expose Create course chat from the course and Chat screens, **not** the Communities feature.
- [ ] List active mentees enrolled in that course as eligible chat participants; select individuals or add all eligible mentees, with the mentor as group admin.
- [ ] Store `type: "group"`, `courseId`, `schoolId`, `createdBy`, and verified `userIds`/membership in the chat room; display the group chat in participants' Chat tabs and open its messages.
- [ ] Authorize group creation and membership server-side using the mentor's assigned course, school scope and active enrollment; never trust arbitrary participant UIDs from the client.
- [ ] Define how enrollment/mentor assignment changes revoke or update group chat access; secure reads, writes, message sends and membership changes with Firestore rules/API checks.
- [ ] Support chat title, optional avatar, participant list and mentor admin controls; make creation idempotent to avoid accidental duplicate chats.
- [ ] Verify Android/Web creation, group messaging, notifications, mentions, unread counts and deep links with multiple accounts.

### Android role-aware course UI

- [ ] Mentors must see **View course**, not learner-only **Learn / Continue reading** calls to action.
- [ ] Show mentor course tools (chapters, lessons, authoring/management where authorized) while hiding mentee-only progress and enrollment actions.
- [ ] Keep mentee Learn / Continue reading, assignment answering, and quiz submission available only to eligible learners; verify SchoolAdmin/SuperAdmin states separately.
- [ ] Test role changes and users who hold multiple school/course memberships.

### Recent assignment chain — implementation complete, validation pending

- [x] Mentor authoring supports separate quiz and assignment checkboxes and multiple assignment questions per lesson.
- [x] API exposes lesson assignment questions and stops automatically treating plain text lessons as assignments.
- [x] Web and Android mentees render and submit answers per assignment question.
- [x] Web and Android mentor marking views show each question with its answer.
- [x] Aggregate assignment question marks into lesson assignment progress.
- [ ] Verify API/Web/Android builds and end-to-end assignment creation → submission → marking → progress, including partial failures/retries.

### Release blockers and checks

- [ ] Re-run and inspect Android, Web, and API CI; distinguish cancelled jobs from actual failures and fix any errors.
- [ ] Confirm current branch/merge state and keep all fixes on the agreed development branch; do not deploy or merge without approval.
- [ ] Verify post/course/story/school HTTPS sharing and Android App Links through login, privacy and enrollment checks.
- [ ] Validate production DB backup and integrity safeguards before any release.

## Core Decision: IDE Is Course-Based

The IDE is a **course-level feature**, not a lesson type and not limited to individual code lessons.

### Behaviour

- A course can have IDE support enabled or disabled.
- When IDE support is enabled for a course, the course UI always shows a **Go to IDE** button.
- The button remains available while the learner is working through the course; it is not dependent on the current lesson type.
- Video, text, quiz, assignment, and other lessons can coexist in an IDE-enabled course.
- The IDE opens the coding workspace for the current course.
- Lessons may still provide coding instructions/challenges, starter material, or references, but they do not own the IDE itself.
- Courses without IDE support do not show the button.

### Suggested course data

```text
course
├── ideEnabled
├── ideLanguage / environment
├── ideStarterFiles
└── other IDE configuration
```

The exact schema can be adjusted when the existing course API/model is updated.

---

## Phase 1 — Course-Based Web IDE

### Current implementation status

- [x] Course database support for `ide_enabled` already exists.
- [x] Course/catalog API already exposes `ideEnabled`.
- [x] Admin/CMS already reads and writes the course IDE setting.
- [x] Development branch `feature/course-ide` created for isolated IDE work.
- [x] Course sandbox runner endpoint implemented with enrollment/mentor authorization.
- [x] Refactor `CodeWorkspace` from lesson-owned to course-owned.
- [x] Add **Go to IDE** on enrolled course pages and keep it available while navigating lessons.
- [x] Keep React Flow as the course IDE **Flow** tab, independent of lesson progress.
- [x] Give linked course mentors access to the same sandbox from the mentor course cockpit.
- [x] Android uses the native course IDE; WebView integration was intentionally superseded.

### Course/Admin

- [x] Add an `ideEnabled` setting to courses.
- [x] Allow the course creator/admin to enable or disable IDE support.
- [x] Persist the IDE enable/disable configuration with the course.
- [x] Return IDE availability from the course API.
- [ ] Add/return additional course sandbox configuration only if required by the final IDE implementation.

### Learner UI

- [x] Show **Go to IDE** whenever the current course has IDE enabled.
- [x] Do not depend on `lessonType === "code"`.
- [x] Keep the button available throughout the course UI.
- [x] Hide the button for courses without IDE support.

### IDE Workspace

Reuse the existing web IDE stack:

- Monaco Editor
- React Flow
- existing Nelsen styling/theme
- existing code execution API where applicable

The workspace should receive **course context** instead of being owned by one lesson.

Target flow:

```text
Course
   │
   ├── Lesson 1
   ├── Lesson 2
   ├── Lesson 3
   │
   └── Go to IDE
          │
          ▼
      Course IDE
```

### Existing Code to Refactor

Current implementation is lesson-based:

```text
web/src/routes/learning.$trackId.lesson.$lessonId.tsx
web/src/components/lms/CodeWorkspace.tsx
```

Refactor this so `CodeWorkspace` can operate as a course workspace.

---

## Phase 2 — Android Course IDE

Android should provide a **native course IDE experience**. Do not redirect learners into the web IDE/WebView.

Target flow:

```text
Android Course
      │
      ├── Lessons
      │
      └── Go to IDE
              │
              ▼
        Native Course IDE
              │
              ▼
        Nelsen sandbox/execution API
```

### Android work

- [x] Show **Go to IDE** for IDE-enabled courses.
- [x] Replace the current WebView IDE implementation with a native Android IDE activity.
- [ ] Finish native editor language tooling: CodeEditor is integrated with monospace editing and course-language selection, but syntax highlighting/language analyzers, indentation behavior, and verified line-number UX still need completion.
- [x] Load course IDE configuration/starter files from the LMS API.
- [x] Connect Run action to the existing authorized course sandbox/execution API. Submit remains deferred until a course-IDE submission contract is defined.
- [x] Persist learner workspace locally so edits survive navigation/restarts.
- [x] Handle execution loading, output, authentication, network, and API error states natively.
- [ ] Add explicit IDE configuration-loading/error UI instead of silently retaining defaults when course IDE config fails.
- [ ] Verify keyboard/input behaviour and larger-screen layouts.

The exact native editor dependency must be approved before implementation.

---

### Android role-specific UI / permissions

- [ ] Audit the Android UI for **Mentee, Mentor, SchoolAdmin, and SuperAdmin** so each role sees only actions, navigation, FABs, menus, course controls, chat/community controls, and learning/admin surfaces that role can actually use.
- [ ] Keep Mentee learning/discovery UI focused on joining schools, enrolling, learning, bookings, chat, groups, stories/status and live viewing; do not expose host/admin controls.
- [ ] Give Mentor Android-native course/learner/material/live/booking workflows only where the API authorizes that mentor's assigned scope.
- [ ] Give SchoolAdmin Android-native school-scoped membership, mentor, course and live-management surfaces; never leak controls for another school.
- [ ] Keep SuperAdmin/high-risk administration Web-first unless a specific native workflow is approved.
- [ ] Add role-switch/sign-out/sign-in regression QA so stale role UI cannot survive identity changes.

### Android role-management UI parity

- [ ] After responsive/multiple-screen-size support, bring mentor and SchoolAdmin management workflows to Android with role-aware layouts and the same permissions/business rules as Web.
- [ ] Share API/domain logic with Web rather than cloning desktop UI; use Android-native phone/tablet navigation and progressively expose management tools by available screen space.
- [ ] Keep Super Admin / high-risk administration Web-first unless a concrete mobile workflow justifies native support.

---

### Deferred Android IDE polish

The remaining native Android IDE editor/tooling work is intentionally deferred and will be revisited after the current LMS roadmap features. It must not block Phase 6 sharing/deep-link work or release stabilization.

---

## Phase 3 — Android Loading, Offline Cache & Study Sync

Android learning screens should remain responsive on slow or unavailable networks and clearly communicate loading state.

### Course action menu

- [x] Replace stacked secondary course action buttons with a top-right **⋮ overflow menu**.
- [x] Move **Go to IDE** into the overflow menu when IDE is enabled.
- [x] Move **Leave Course** into the overflow menu.
- [x] Keep the primary learning/navigation action directly accessible instead of hiding it in the overflow menu.
- [x] Keep destructive actions such as leaving a course clearly identified and confirmed before execution.

### Loading UX

- [x] Show a spinner/progress state while loading course catalogs, tracks, course details, lessons, and study progress.
- [x] Do not show an empty-state message until the corresponding API request has completed.
- [x] Preserve already-cached content while refreshing in the background where possible.
- [x] Show retry/error state when neither network nor cached content is available.

### Offline cache

- [x] Cache course/track metadata required by enrolled learners.
- [x] Cache lesson metadata/content that is safe and practical for offline study.
- [x] Cache learner study/progress state locally.
- [x] Define cache freshness/expiry rules so stale server data is refreshed without destroying offline usability.
- [x] Make cached enrolled-course content available when the device is offline.

### WorkManager sync

- [x] Add a network-constrained WorkManager study-sync worker.
- [x] Queue locally changed study/progress records for synchronization instead of losing them when offline.
- [x] Push pending local progress to the LMS API when connectivity returns.
- [x] Pull relevant server-side progress/content changes and reconcile the local cache.
- [x] Make sync retry-safe/idempotent so repeated worker runs do not duplicate progress.
- [x] Expose syncing/synced/offline state where useful to the learner.
- [x] Show a persistent, compact Telegram-style **Offline / Waiting for network** indicator while connectivity is unavailable; remove it automatically when connectivity/sync recovers.
- [x] Schedule periodic background sync and trigger immediate sync after important local study changes when network is available.
- [x] **Final Phase 3 task:** add an authenticated batch progress-sync API with idempotency keys; update Android WorkManager to batch queued progress, safely retry the same request, and reconcile the authoritative server response without allowing progress to move backwards.

---

### Explicit offline material downloads

- [ ] Add opt-in **Download for offline** controls; never automatically download large lesson media/materials just because a learner enrolls.
- [ ] Let learners cherry-pick downloads at course, module, lesson, and individual material/media level where practical.
- [ ] Show estimated/download size before starting and current storage used by offline LMS material.
- [ ] Add Wi-Fi-only preference for large downloads, plus download progress, pause/cancel/retry, and clear/remove controls.
- [ ] Store downloaded PDFs/images/video/material files safely and make lesson playback/viewing resolve to the local copy while offline.
- [ ] Detect changed/removed server material and refresh or invalidate the local file without deleting unrelated offline study data.


## Phase 4 — Video Lesson Controls

Improve video lessons on both Web and Android.

Controls:

- [x] Play / Pause
- [x] Mute / Unmute
- [x] Volume
- [x] Seek/progress bar
- [x] Current time / duration
- [x] Fullscreen
- [x] Playback speed:
  - 0.5x
  - 0.75x
  - 1x
  - 1.25x
  - 1.5x
  - 2x
- [x] Optional 10-second rewind/forward controls.

Android can use the native video player controls while Web exposes equivalent controls.

---

## Phase 5 — YouTube Live Learning

**Approved architecture:** Only Mentor, SchoolAdmin, and Admin roles may create/start a live session. Mentees are viewers only. All live broadcasts use the single Nelsen-owned YouTube channel; creators do not connect personal YouTube channels.

### Future school-owned YouTube channels

For the current rollout, Nelsen owns the channel and therefore retains the platform's learning-video/replay library. Multi-school channel ownership is a later Super Admin milestone.

- [ ] Add optional YouTube channel connection/configuration when a Super Admin creates or manages a school.
- [ ] Allow each school to use its own YouTube channel for school-owned live sessions and replays.
- [ ] Keep the Nelsen-owned YouTube channel as the default/fallback for schools without a connected channel.
- [ ] Store school-level channel ownership/connection metadata securely; never expose YouTube OAuth credentials or stream keys to learner clients.
- [ ] Route live creation, replay ownership, moderation, and history to the correct school channel.
- [ ] Add channel connection/health/reconnect controls to the Super Admin school dashboard.

Nelsen will **not process, relay, transcode, or store the live video stream**.

The current live transport is explicitly **YouTube-hosted streaming**. Nelsen owns the channel/integration, permissions, metadata, UI, notifications, and replay references; YouTube carries the live video bytes.

YouTube handles the video infrastructure.

Architecture:

```text
VIDEO

Mentee
   │
   ▼
YouTube Live
   │
   ▼
Viewer


APPLICATION

Mentee
   │
   ▼
Nelsen API
   │
   ▼
Nelsen Users


NOTIFICATIONS

Nelsen
   │
   ▼
FCM
   │
   ▼
Users
```

### Hosts — Mentor / SchoolAdmin / SuperAdmin

- [x] Replace manual **Link YouTube Live** with **Go Live**: hosts never create or paste a YouTube link.
- [x] Create a YouTube broadcast + ingest stream through the Live Streaming API, bind them, create the Nelsen live event, and return the ephemeral RTMPS ingest target to Android.
- [x] Publish Android camera + microphone directly to YouTube over RTMPS; Nelsen does not relay video bytes.
- [x] Associate the live session with the Nelsen creator and an explicit course, school, or platform audience.
- [x] Store live metadata in Nelsen using the existing `hub_events` model plus `youtube_live_sessions` broadcast/stream metadata. Never persist the RTMPS stream secret.
- [x] Track live status as scheduled/live/ended and sync those transitions server-side from YouTube Data API when `YOUTUBE_API_KEY` is configured.
- [x] Use one Nelsen Google OAuth project/client with encrypted channel refresh tokens stored per platform or per school. School lives prefer their own connected channel and fall back to the Nelsen platform channel.
- [x] Add SchoolAdmin and SuperAdmin channel connection UI. SchoolAdmin can connect only their school; SuperAdmin can connect the platform/default channel and any school channel.
- [ ] Complete production Google OAuth configuration/verification and add the production redirect URI before enabling automatic Go Live in production. Do not leave the OAuth app in Testing for school rollout because non-basic test authorizations expire after seven days.
- [ ] Request a YouTube Data API quota increase before high-volume multi-school rollout. Creating a fresh live currently uses three 50-unit write calls (broadcast insert + stream insert + bind), before low-cost status reads.

### Mentees / viewers

- [x] Mentees can discover, join, and watch linked live sessions but cannot create/start broadcasts.
- [x] Apply scoped visibility before exposing a live session: course → enrolled learners/linked staff, school → active school members, platform → signed-in Nelsen users.

### Notifications

When a live session starts:

```text
Live starts
   ↓
Nelsen updates live status
   ↓
FCM notification
   ↓
Users receive "X is live now"
   ↓
Watch Live
```

- [x] Keep live state monotonic so provider sync never downgrades an active `live` session back to `scheduled` during propagation delay.
- [x] Reconcile the signed-in Android user's FCM token on every app start so reinstall/token rotation/account switching cannot leave live recipients without a registered token.
- [x] Support Android Picture-in-Picture for both publishing and watching a live session so leaving the app does not intentionally stop the active live experience.
- [x] Add Android host-studio controls for microphone mute/unmute, camera pause/resume, camera flip, screen sharing, canonical Nelsen live sharing, and end-live without reconnecting the active broadcast.
- [x] Run Android screen capture under a media-projection foreground service for modern Android background/security requirements.
- [x] Remove the current device token from the signed-out user's FCM token slot before account switching.
- [ ] Add browser live publishing through a Nelsen-owned WebRTC/WHIP-to-RTMP relay. Browser camera/screen capture cannot publish directly to the existing RTMPS ingest endpoint, so do not ship a fake web Go Live button until this transport is deployed.
- [x] Keep live-session Android UX provider-neutral; users see Nelsen Live rather than upstream video-provider branding.
- [x] Send FCM live-start notification when Nelsen transitions the session to `live`.
- [x] Notification opens the correct linked live session on Android, including foreground and background notification-tap paths.
- [x] Avoid duplicate live notifications with a one-time `live_notified_at` claim before fanout.
- [x] Detect the YouTube broadcast state automatically and drive scheduled → live → ended transitions without a manual client status update when `YOUTUBE_API_KEY` is configured.

### Viewer

- [x] Add **Live Now / Scheduled Live / Replay** state to Nelsen event cards.
- [x] Play/embed the linked YouTube Live/replay stream inside Nelsen Web.
- [x] Play/embed the linked YouTube Live/replay stream inside Nelsen Android.
- [x] Show Nelsen event title/status/actions around the stream on Web and Android.
- [ ] Handle scheduled, live, offline, and ended states.

### History

- [x] Store live session metadata/history in `hub_events`; ending a live does not delete its audience association or YouTube URL.
- [x] Show ended sessions in Android **Past** schedules and the Web **Live history** replay surface.
- [x] Link ended sessions back to the same YouTube video for replay when the replay remains available.
- [ ] Detect replay/offline availability from YouTube rather than assuming every ended YouTube URL is still playable.

---

## Social Milestone — Story/Status Viewer Receipts

Current stories maintain an aggregate view count and local seen state. To show the owner exactly who viewed a status/story:

- [x] Record one authenticated viewer receipt per story in the private LMS `story_view_receipts` table instead of exposing viewer identities under the client-readable RTDB story node.
- [x] Prevent duplicate viewer receipts with a `(story_id, uid)` primary key while keeping the RTDB aggregate `views` count.
- [x] Add an owner-only **Viewed by** bottom sheet with avatar, name, and viewed time.
- [x] Enforce receipt privacy through authenticated API endpoints: viewers can only record their own authenticated view and only the story owner can list receipts.
- [x] Expire viewer identities with the story's `expiresAt`; the server reaper removes expired receipts hourly, including receipts for stories closed/deleted before that original expiry.

---

## Phase 6 — Android Deep Links & Sharing

Make app content shareable with links that open the exact destination in Nelsen Android when installed and fall back safely to Web when it is not.

### Link targets

- [x] Share/open a specific **community post** using `/posts/{communityId}/{postId}`; native routing lands on `PostDetailActivity`.
- [x] Share/open a specific **story/status** by canonical story ID, including cold-start loading and expired/deleted handling.
- [x] Share/open a specific **course/track** from `/courses/{trackId}` in native `TrackLearnActivity`.
- [x] Share/open a specific **school** from `/schools/{schoolId}` in its filtered native course catalog (school title long-press Share).
- [x] Share/open `/groups/{groupId}` directly in native `CommunityDetailActivity`; opening does not auto-join the recipient.
- [x] Preserve the target through onboarding, Login/SignUp, PIN/LockScreen, and email-verification navigation so authentication returns to the originally shared content.

### Android App Links

- [x] Define stable HTTPS namespaces for posts, stories/statuses, courses, schools, and groups. Community posts use `/posts/{communityId}/{postId}` because native authorization/loading requires community context.
- [x] Add Android `autoVerify` intent filters for canonical HTTPS App Link namespaces on the Nelsen domain.
- [ ] Publish and verify `assetlinks.json` for the production Android signing certificate.
- [ ] Route each link to the correct native Activity/screen and validate missing/deleted/private content gracefully.
- [x] Upgrade the existing Community post Share action from text-only sharing to a canonical HTTPS post link.
- [x] Add native **Share** actions for stories/statuses, courses, schools, and groups using canonical HTTPS links rather than app-only custom schemes.
- [ ] Consolidate share URL construction and target routing behind a reusable Nelsen sharing contract across Android and Web; avoid divergent per-feature links.
- [ ] E2E test shared posts, stories, courses, schools and groups on installed-app, browser-fallback, logged-out, private/deleted and expired-content paths.
- [x] Keep non-looping Web fallback routes for shared posts/stories/groups and exact Web redirects for courses/schools when the app is not installed.
- [ ] Respect membership/enrollment/privacy rules when opening shared school/course/community/group content; a shared group link must verify membership/join policy before opening the group.

---

## Android Release Quality — Responsive Screen Sizes

- [ ] Audit all Android screens across compact phones, standard phones, large phones, tablets, and landscape orientation. **In progress:** repository-wide Android layout pass underway: main shell/Home/Profile/Groups/Chat, auth/onboarding, stories/media, school/course catalog and dialogs.
- [ ] Replace fixed dimensions/positioning that clip, overlap, or leave excessive whitespace with responsive ConstraintLayout/Compose sizing and resource qualifiers where appropriate. **In progress:** course catalog header can now scroll independently on compact-height/font-scaled screens; Login no longer assumes a 300dp hero width; Add Course no longer assumes a fixed 300×550dp dialog and can scroll on compact displays; onboarding/profile/media previews now scale within available screen bounds.
- [ ] Add adaptive spacing, typography, image/media sizing, dialogs/sheets, lists, navigation, and form layouts for different screen widths/heights and display densities. **In progress:** tablet bottom navigation + Chat master/detail are wired; school discovery now uses a `sw600dp` master/detail shell (schools left → selected school's courses right), tablet school deep links enter that shell, and course learning is a true chapters-left/material-right split with chapter taps loading material in-screen. Phone navigation remains full-screen. Remaining responsive QA covers other screens, IME/system bars and font scaling.
- [ ] Finish the tablet LMS/discovery **progressive master-detail shell** instead of stretching phone Activities:
  - Home → Schools: school list/navigation pane + selected school preview/details pane.
  - School → Courses: selected school becomes parent context on the left; its course catalog/detail occupies the right.
  - Course → Learning: course/chapter/lesson navigation stays left; selected lesson/material (video/PDF/text/quiz/assignment/IDE where applicable) stays right.
  - Back moves one hierarchy level outward while preserving the parent context instead of tearing down the entire tablet surface.
  - Deep links into school/course/lesson should reconstruct the correct pane hierarchy.
  - Phones retain the existing single-pane/full-screen Activity flow.
  - Do **not** force this shell onto unrelated screens: Chat keeps conversation master/detail; Profile, Settings, stories/status viewer, forms and dialogs remain normal adaptive surfaces.
- [ ] Complete **scheduled + instant Live** end-to-end on Android/API:
  - Mentor/School Admin/Super Admin can choose **Go live now** or **Schedule live**; scheduled live keeps the selected date/start time instead of forcing `System.currentTimeMillis()`.
  - **Host targeting UX:** School is the default radio-style audience and automatically uses the host's active school (currently Nelsen for the test accounts). Course reveals a course dropdown; Mentor only receives courses assigned to them, while SchoolAdmin can choose courses in their active school. YouTube is linked once per school and reused for later lives; SuperAdmin manages the per-school YouTube connection when creating/updating schools.
  - Scheduled live creates the YouTube broadcast + Nelsen Hub event ahead of time, is listed on Home/All Schedules for the permitted audience, and remains `scheduled` until YouTube reports it live.
  - **Audience isolation is enforced by the API, not only UI:** mentors and School Admin see live sessions only for their active school; mentees see school-wide lives for their active school and course-scoped lives only for courses they are actively enrolled in; course mentors see course lives they teach. Admin/SuperAdmin platform broadcasts remain the explicit cross-school exception.
  - Live cards never use seat reservation semantics: CTA is **Join live** for viewers (scheduled/live; replay after end). The creator gets **Go live** for scheduled/instant sessions and enters the existing `GoLiveActivity` host flow.
  - Add canonical app link `https://nelsen-savannah.co.ke/live/{eventId}`; sharing a live shares the Nelsen link, not the raw YouTube URL. Deep-link resolution fetches the event, enforces audience access, then routes creator → host/Go live and everyone else → `LiveViewerActivity`.
  - Preserve instant-live behavior as the fast path through the same event/deep-link model; never expose/persist the RTMPS ingest key in links or event records.
  - Add reminders/notifications for scheduled live and regression coverage for creator/viewer roles, course/school/platform audience, scheduled/live/ended states, deep links and unavailable YouTube streams.
- [ ] Extend the **adaptive pane policy across tab-owned content where it naturally improves continuity**:
  - Home schedule/events: list/timeline stays as parent context; selected event/live opens in the detail pane on tablets. Create/edit event/live uses an adaptive detail/form pane rather than a narrow phone dialog stretched across the tablet.
  - Groups: group/community list → selected group; inside a group, feed/post list → selected post/comments in the detail pane where width permits.
  - Posts/status/stories opened from tab content should use the tab's available detail pane on large screens where practical; immersive media/story viewing may still take the full surface when that is the better experience.
  - Keep bottom-nav/tab selection stable while opening/closing tablet detail panes; Back closes/drills out of detail before changing tabs.
  - Reuse the same width/inset/font-scale/IME rules across these adaptive surfaces; phones retain existing single-pane navigation.

- [ ] Verify keyboard/IME, system bars, display cutouts, gesture navigation, and accessibility font scaling do not hide actionable content.
- [ ] Add representative multi-device screenshot/layout tests and release QA for supported screen-size buckets.

---

## Identity & Role Upgrade Reconciliation

- [x] Keep Firebase UID as the permanent identity when Mentee/other users are promoted to Mentor.
- [x] Preserve/backfill the canonical base user during role upgrades instead of moving/deleting user data.
- [x] Reconcile legacy Android `/users/{uid}`, LMS `lms/users/{uid}`, `roles/{uid}`, and Mentor `/mentors/{uid}` data by UID.
- [x] Make Mentor promotion idempotently create/backfill Mentor profile data.
- [x] Android email login falls back to authenticated `GET /lms/me` when legacy user data is missing, allowing previously broken upgraded accounts to self-repair.
- [x] Web and Android consume the same canonical LMS identity/role source.
- [ ] Add regression tests for Mentee → Mentor → sign-out → sign-in on Web and Android, including legacy accounts missing `/users/{uid}` or `/mentors/{uid}`.

---

## Stabilization Milestone — Profiles, Mentor/SchoolAdmin & Live Release

This milestone tracks the current production-hardening work before the remaining deferred LMS features.

### Canonical profiles and mentor materials

- [x] Add canonical profile name, bio, and profile-photo updates through the LMS API.
- [x] Keep Web and Android profile surfaces synchronized with canonical LMS profile data.
- [x] Expose uploaded mentor materials through the LMS API with access-aware authorization.
- [x] Preserve canonical profile fields during authentication hydration instead of overwriting them with stale identity-provider values.

### Mentor / SchoolAdmin integration

- [x] Resolve school context from active school memberships rather than stale mirrored school fields.
- [x] Scope mentor learner/progress data to courses assigned to that mentor.
- [x] Scope the Web mentor workspace to assigned courses.
- [x] Keep SchoolAdmin student, mentor, membership, join-request, and course-management surfaces school-scoped.
- [ ] Validate mentor course/learner/progress scoping against production data and close any remaining authorization edge cases.
- [ ] Validate SchoolAdmin student, mentor, membership, assignment, join approval/rejection, and course controls against active school membership.
- [ ] Keep SuperAdmin expansion as a later milestone rather than blocking the current school release.

### Live hardening and end-to-end validation

- [ ] Fix canonical live joining end-to-end: `/live/{eventId}` must resolve the authorized event and open the native viewer/host destination.
- [ ] Verify school-wide live notification fanout reaches every active school member with a current FCM token; log recipient/sent/missing-token/failed counts and make failed delivery diagnosable.
- [ ] Persist live-start alerts in the same in-app Notifications feed as other notifications and make tapping a live notification open the linked live session.
- [ ] Add/verify the Firebase Realtime Database `.indexOn: "timestamp"` rule for `Notifications/$uid` so notification feed queries are server-indexed.

- [x] Require active school membership for school-scoped live hosting.
- [x] Require mentors to be assigned to a course before hosting a course-scoped live session.
- [x] Authorize manual live-status changes by the acting host/admin.
- [x] Track YouTube playback availability and expose unavailable-live state to Web and Android.
- [x] Add live sharing on Web and Android.
- [x] Move ended live sessions into replay/history immediately.
- [ ] Run the production end-to-end Android live test: connect channel → create live → Android camera/mic → RTMPS → YouTube → learner playback.
- [ ] Verify FCM notification taps, deep links, and Share actions against a real live session.
- [ ] End the real broadcast and verify scheduled/live/ended transitions plus replay/history placement.
- [ ] Test private, deleted, unavailable, and replay-disabled YouTube broadcasts and ensure Web/Android fail gracefully.
- [ ] Translate provider/API live-start failures into Nelsen-facing messages (for example, channel live access still activating) instead of exposing a generic 502 or provider-specific wording.
- [ ] Verify YouTube OAuth/channel connection health after production credentials are configured.
- [ ] Add browser hosting later: Web camera/mic → WebRTC publishing layer/gateway → YouTube RTMP/RTMPS. This is deferred and must not turn the Nelsen API into a video relay/transcoding server.

### Course authoring and destructive actions

- [x] Restore standalone lesson quizzes with multiple questions/options and selected correct answers for automatic marking.
- [x] Restore lesson-level mentor-marked assignments in the course editor.
- [x] Add separate Quiz and Assignment checkboxes to lesson authoring; support multiple assignment questions alongside quiz questions.
- [x] Return lesson-linked assignment questions in the shared API DTO and show question-by-question answer inputs on Web and Android mentee lesson screens.
- [x] Wire per-question assignment submissions to their assignment IDs and show each question/answer in Web and Android mentor marking queues.
- [x] Aggregate question marks into lesson assignment progress rather than overwriting progress with the most recently marked question.
- [x] Stop treating plain text lessons as assignments unless assignment is explicitly enabled.
- [ ] Validate the full multi-question assignment flow on Web and Android against the deployed API, including partial failures, retries, grading and progress.
- [ ] Verify Web, API and Android CI builds complete successfully after the assignment integration.
- [x] Remove IDE/code-lab from lesson media choices; IDE remains course-owned.
- [x] Add multi-select lesson deletion in the course editor.
- [ ] Add safe backend course/track deletion with transactional cleanup of dependent LMS records.
- [ ] Add single-course deletion UI backed by the safe deletion service.
- [ ] Add multi-select course deletion with one confirmation and clear partial/failure handling.
- [x] Replace per-module course-editor loading with one course-authoring metadata request/query returning chapters + lesson metadata only (never PDF/video bytes).

### Deployment and database protection — required before production deployment

- [x] Create an automatic timestamped SQLite snapshot before deployment.
- [ ] Abort deployment if the database backup cannot be created or validated.
- [ ] Add pre-deploy and post-deploy LMS database sanity checks for critical tables/counts/relationships.
- [ ] Ensure normal deployment/startup cannot seed, purge, clear, recreate, or silently replace the production LMS database.
- [x] Fix the `school_memberships.invite_token` migration-order warning.
- [ ] Verify all current lesson/media records still resolve to valid storage paths before deployment.
- [ ] Keep the recovered SQLite database and known-good backup available as rollback material until PostgreSQL migration is complete.

### PostgreSQL migration — after SQLite stabilization

- [ ] Provision the production PostgreSQL database.
- [ ] Apply/validate the LMS PostgreSQL schema and migrations.
- [ ] Migrate the complete SQLite dataset while preserving IDs and relationships.
- [ ] Compare critical row counts and relationship integrity between SQLite and PostgreSQL.
- [ ] Switch production to `DATABASE_URL` only after validation and confirm health reports PostgreSQL as the LMS primary.
- [ ] Keep SQLite as a temporary rollback source during cutover.
- [ ] Add automated PostgreSQL backups/retention and an off-host backup strategy.



### LMS performance, school access and applications

- [ ] Add Redis-backed API caching for expensive read-heavy LMS/catalog/course/school queries with explicit TTLs and invalidation on writes; measure slow endpoints before and after caching.
- [x] Cache the public school directory and published course catalogs per school in Redis (separate keys, short TTLs, periodic refresh, invalidate on school/course writes). Never cache enrollment/progress/roles in shared keys.
- [ ] Diagnose and verify phone-width Schools → Courses navigation on a real device: distinguish empty published catalog from API error, validate selected schoolId and refresh/retry behavior.
- [ ] Complete the school application flow across API/Web/Android: Apply to school → pending/application status → approved/active membership → rejected state where applicable.
- [x] Android school course list exposes Apply to school and pending membership state.
- [x] Android blocks opening course learning content unless the user is actually enrolled in that course.
- [x] Harden module/lesson learning access at the API boundary with active-school-membership + course-enrollment checks (staff roles follow scoped staff access); legacy module fallback cannot bypass the gate.
- [ ] Finish deep-link regression verification so direct/shared course and lesson links cannot bypass the same membership/enrollment rules.
- [ ] Add regression coverage for non-member, pending applicant, active school member but unenrolled course, and enrolled course access.

### Android status / story media

- [x] Allow users to select and upload either photos or videos when creating a status/story.
- [x] Render video statuses in the story viewer while preserving legacy image stories.
- [x] Pause story progress and video playback while the viewer is held down; resume on release/cancel.
- [x] Match video-status progress to the video's actual playback duration; image statuses keep the fixed image duration.

### Chat reliability and attribution

- [x] Purge rejected local-only Room messages after a successful authoritative Firestore sync so stale failed test sends do not remain in chat.
- [x] Show a visible failed-send flag on outgoing messages whose Firestore send fails.
- [x] Shared announcements include a canonical app link that routes recipients back into the Announcements chat.
- [x] Show sender names on incoming bubbles in group/system conversations so multi-user messages are attributable.

### Android community reactions and app distribution polish

- [ ] Replace the generic heart-like group post reaction with a Reddit-style upvote interaction using an original Nelsen SVG (do not copy Reddit artwork); preserve current vote persistence/count behavior.
- [x] Remove the main FAB shadow halo so it visually belongs with the bottom glass navigation.
- [x] Place Log out directly below Privacy policy in Profile settings.
- [x] Until the Play Store listing is live, Share app uses the Nelsen browser download URL instead of a Play Store URL.
- [ ] Re-enable Rate us when the public Play Store listing is available and route it to the store listing.

### Chat composer and media picker polish

- [ ] Redesign the in-chat attachment/media/data selection sheet to match the interaction quality of **Samsung Messages / Telegram** while keeping Nelsen's own visual language.
- [ ] Add a compact attachment launcher for gallery/photos, camera, video, files/documents, and other supported learning/chat data.
- [ ] Add voice-note recording and sending, including record/cancel/preview/send states and playback in chat.
- [ ] Keep attachment selection fast, touch-friendly, and consistent across direct chats, groups, and announcement-capable chat surfaces.
- [ ] Harden media upload progress, retry, cancellation, failed-send state, and attachment permissions before release.


---
## Implementation Order

1. Convert IDE availability from lesson-based to **course-based**.
2. Add course IDE configuration/API support.
3. Refactor the Web `CodeWorkspace` into a course workspace.
4. Add persistent **Go to IDE** course UI.
5. Replace Android WebView IDE with the native course IDE.
6. Add Android loading states/spinners across course/track/lesson fetches.
7. Add Android offline course/study cache.
8. Add WorkManager offline study-progress/API synchronization.
9. Improve Web/Android video controls.
10. Add YouTube Live session creation/linking.
11. Add FCM live notifications.
12. Add Web/Android live viewers.
13. Add live session history and ended-live handling.
14. Add verified Android deep links + sharing for community posts, stories/statuses, courses, and schools.

---

## Architecture Rules

### IDE

```text
Course owns IDE availability.
Lessons provide learning content.
IDE provides the shared coding workspace.
```

### Live Video

```text
YouTube owns the video stream.
Nelsen owns users, courses, metadata, permissions, UI and notifications.
```

The Nelsen backend should not become a video streaming server.

---

## Completed Platform Maintenance — Android In-App Updates

- [x] Check the release API before allowing normal app launch when a newer mandatory version exists.
- [x] Download APK updates with WorkManager so downloads survive backgrounding/activity changes.
- [x] Periodically check for updates and prefetch newer APKs in the background.
- [x] Reuse a prefetched APK and prompt the user to install when it is ready.
- [x] Verify downloaded APK SHA-256 when the release API provides a checksum.
- [x] Prevent duplicate update downloads with unique WorkManager jobs.
- [x] Clean stale APKs and incomplete update files to control storage usage.
- [x] Install through FileProvider / Android package installer.
- [x] Release the launcher splash when a mandatory update is detected so the update sheet is visible without continuing into the app.
- [x] Show the update sheet immediately when a newer version is detected while WorkManager downloads the APK in the background.
- [x] Keep normal app navigation blocked for a mandatory update until the update path is handled.

---

## Android Profile Update — Implemented; verification remains

Do this later after the current LMS roadmap work.

- [x] Android `EditProfileActivity` and phone/night layouts already provide Edit Profile UI.
- [x] Update first/last name and bio, pick/upload a profile photo, and submit changes to authenticated canonical LMS `updateMyProfile` API.
- [x] Require nonempty names; disable Save during API request; show upload/auth/network/API errors and success; update local user cache after saving.
- [x] The editor exposes profile fields rather than direct role/identity privilege editing.
- [ ] Field QA: edit a name/bio/photo, restart/sign in on another device and confirm canonical sync, image permissions and cache consistency.

---

## Final Deferred Infrastructure — Piston Code Runner

Do this **after the LMS/live roadmap work above**, alongside the final Didit/distribution work.

- [ ] Self-host Piston code execution on Nelsen infrastructure.
- [ ] Set `PISTON_URL` to the private Nelsen runner.
- [ ] Verify Web and Android Run/Submit execution against the private runner.
- [ ] Verify runner isolation, resource/time limits, supported course languages, failure handling, and production monitoring.
- [ ] Remove dependence on the former public EMKC Piston endpoint. Until the private runner is deployed, non-HTML Run requests may return 502 on both Web and Android.

---

## Final Deferred Decision — Didit SDK / APK Size

Do this **after the LMS/live roadmap work above**.

The current Android app bundles `me.didit:didit-sdk` and its native/media dependencies, which materially increases distribution size.

- [ ] Measure the final APK/AAB contribution from Didit and its transitive dependencies.
- [ ] Decide whether KYC should remain bundled, move to Didit's hosted/web verification flow, or be isolated into an Android dynamic feature where distribution supports it.
- [ ] Do not implement arbitrary post-install loading of the Maven/native SDK as an asset; choose a supported delivery architecture first.
- [ ] Preserve the existing KYC flow until this decision is made.


---

## LMS Document Attachments — November 2026

Support course reference documents and learner file submissions through the existing private media pipeline.

- [x] Extend media MIME/extension mapping for DOC/DOCX, XLS/XLSX, PPT/PPTX and TXT.
- [x] Add assignment attachment metadata with additive SQLite/Postgres migrations.
- [x] Add submission attachment metadata without replacing legacy submission media URL fields.
- [x] Allow authenticated learners to request private upload tickets for their own submission documents.
- [x] Validate that assignment and submission attachments are finalized media uploaded by the submitting/assigning user.
- [x] Add Web assignment creation attachments, learner submission uploads and attachment links in the mentor marking queue.
- [x] Add Android assignment creation/submission uploads and open/download fallback for attached files.
- [x] Restrict attachment playback to the uploader, eligible assignees/enrollees, assignment creator and authorized school staff.
- [ ] Add a consistent in-app document preview for PDF and images on Android and Web; Office formats need a trusted conversion/preview strategy rather than a public third-party viewer.
- [ ] Verify Office MIME types from Android document providers, file-size limits, storage CORS, SQLite and PostgreSQL migrations.
- [ ] Run API, Web and Android CI on the current follow-up PR head; exercise mentor → learner → marker across two accounts.
- [ ] Confirm offline Android downloads and file cleanup/retention policy.



### Mentor-controlled unit unlock dates
- [x] Allow an assigned mentor to update a module/unit unlock date and close date from the course authoring panel.
- [x] Reuse the existing module update authorization: mentor must be linked to that course; school and super admins retain their existing access.
- [x] Changing a unit's release date updates availability for all lessons in that unit; setting it to now/past unlocks the unit.
- [ ] Verify with a mentor and learner account on Web and Android; confirm the learner outline refreshes and locked lessons become available.
