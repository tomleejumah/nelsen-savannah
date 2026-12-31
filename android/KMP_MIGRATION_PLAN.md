# Kotlin Multiplatform migration plan

This plan moves the Nelsen Savannah member app from the current Android-only
Java/Kotlin project to one Kotlin Multiplatform (KMP) codebase for Android and
iOS. The existing Android app keeps shipping until the shared app matches it.

Kotlin Multiplatform and Compose Multiplatform for iOS are stable. Apple and
Google review the finished app, not the framework used to build it. A KMP app
can be published on the App Store and on Google Play.

## Goals

- One shared Kotlin codebase for Android and iOS.
- Keep the current Play listing, application id `com.app.nisisiafrica`, signing
  key, Firebase project, API, and deep links.
- Ship every intermediate Android release without breaking installed apps.
- Choose the payment method from the build and the store.
- Restart the displayed Android version at `0.1.01`, and roll the minor number
  after `.99`.

## Current app

The shipping app lives in `android/`. It is an XML and View Binding app. There
is no Compose UI, no shared module, and no iOS project.

| Item | Current value |
| --- | --- |
| Application id | `com.app.nisisiafrica` |
| minSdk / targetSdk / compileSdk | 26 / 35 / 36 |
| UI | XML layouts, Activities, Fragments |
| Language | Mostly Java screens; Kotlin for repositories, Room, chat, and updates |
| Source size | About 111 Java files and 48 Kotlin files under `app/src/main` |
| Screens | 37 activities and 7 fragments |
| Modules | `:app`, `:CustomSnackbarLib`, `:overlapimagelistview` |
| Backend | LMS API at `https://api.nelsen-savannah.co.ke/` plus Firebase Auth, Realtime Database, Firestore, FCM, and Storage |
| Published APK | `1.0.774`, version code `1774` |

`android/version.properties` still says `1.0.74` / `75`. GitHub Actions overwrites
the version during a `main` release and does not commit that file.

## Payment rules

Courses are digital goods. Each store build must use that store's billing.
Debug builds can use Paystack so development does not depend on store accounts.

| Build | Payment method |
| --- | --- |
| Android debug | Paystack hosted checkout |
| Google Play | Google Play Billing |
| App Store | Apple In-App Purchase |
| Web | Paystack |
| Website sideload APK | Paystack, or paid checkout disabled. Play Billing normally requires a Play install. |

Today every Android build opens the API `checkoutUrl` in the browser.
`PaymentActivity` sends `platform: "android"`, and the API still selects one
global provider. Google Play Billing is not in the Gradle files.

When billing is split:

- Debug Android keeps the current Paystack flow in `PaymentActivity`.
- Play release launches Google Play Billing and grants access only after the API
  verifies the purchase.
- iOS uses StoreKit and grants access only after the API verifies the
  transaction.
- The API chooses the provider from the verified channel. Older app versions
  that already paid keep their access.
- `AllCoursesActivity` must use the same paywall as `TrackLearnActivity`.
  Today the paid flow is enforced in `TrackLearnActivity` and `PaymentActivity`.
- Web stays on Paystack. A course bought on the web can open in the mobile apps
  when that course is also sold through the store.

Payment files:

- `android/app/src/main/java/com/app/nisisiafrica/PaymentActivity.java`
- `android/app/src/main/java/com/app/nisisiafrica/TrackLearnActivity.java`
- `android/app/src/main/java/com/app/nisisiafrica/AllCoursesActivity.java`
- `android/app/src/main/java/com/app/nisisiafrica/Interfaces/LmsApiService.java`
- `android/app/src/main/java/com/app/nisisiafrica/data/Model/LmsModels.java`
- `android/app/src/main/AndroidManifest.xml` (`nelsensavannah://payment-result`)
- `api/src/services/payments/paymentService.js`
- `api/src/services/payments/providers.js`
- `web/src/components/lms/EnrollPaywall.tsx`
- `PAYMENTS_ROADMAP.md`

## Version numbers

The last published APK before this change was `1.0.774`, version code `1774`.
GitHub Actions had been setting the name from the workflow run number, which is
why the display version passed 700.

Release builds now read the published APK from
`https://api.nelsen-savannah.co.ke/lms/app/android` and choose the next version
with `android/scripts/next_release_version.py`. The display name restarts at
`0.1.01`. The version code stays above the published code, because installed
apps compare version codes in
`android/app/src/main/java/com/app/nisisiafrica/Utils/AppUpdateManager.kt`.

| Field | Next release |
| --- | --- |
| versionName | `0.1.01` |
| versionCode | `1775` |

After each `.99`, flip the next number and start the patch at `01`:

- `0.1.01` … `0.1.99`
- `0.2.01` … `0.2.99`
- `0.3.01`
- `0.99.99` … `1.0.01`

`versionCode` increases by 1 on every published release. The local
`bumpVersion` task uses the same rollover. Pull request builds use the
committed `version.properties`. The new name appears on devices after this
change is merged and the Android release workflow publishes the APK.

## Approach

Keep `android/` as the production app. Add the KMP project beside it. Do not
rewrite every screen in one release.

Share code in this order:

1. Models, API client, and enrollment rules.
2. Repositories, after Android `Context`, Room, and Firebase types are removed
   from the shared interfaces.
3. One Compose Multiplatform screen at a time.
4. Platform services behind small interfaces: billing, push, camera, PDF, live
   video, biometrics, sign-in, and the APK installer.

Java screens cannot move into shared code as they are. Convert a file to Kotlin
when that feature is migrated. Leave the Java screen in the current app until
the shared screen matches it.

The new Android app uses the same application id, so it updates the existing
install. iOS is a new App Store listing. iOS builds need a Mac with Xcode, or a
macOS GitHub Actions runner.

Suggested project layout:

```text
mobile/
  shared/          commonMain, androidMain, iosMain
  androidApp/      Android shell, same application id
  iosApp/          Swift shell and Xcode project
android/           current shipping app, until parity
```

## Compatibility

Each release of the current app must still install, log in, open courses, and
receive updates.

- Old APKs keep working against the current API.
- New payment endpoints are added beside the current Paystack checkout.
- Room database `main_database` and saved login data migrate in place.
- Deep links stay on `https://nelsen-savannah.co.ke/` for `/posts/`, `/chats/`,
  `/stories/`, `/courses/`, `/schools/`, `/groups/`, and `/live/`.
- `nelsensavannah://payment-result` stays until the new payment return path is
  live.
- The in-app updater keeps requiring a higher version code.
- Firebase paths and LMS JSON envelopes stay the same.
- Do not change the application id, signing key, or update URL during the
  migration.

## Where to begin

1. Release versions restart at `0.1.01` and roll over after `.99`. The version
   code keeps increasing from `1775`.
2. Add the KMP modules and confirm the current `android/` app still builds.
3. Move LMS models and the API client into `shared`.
4. Build login, home, schools, and the course catalog in Compose Multiplatform.
5. Add the payment split on Android, web, and the API together.

## Phase 0 — foundation

Status: pending

- Create `shared`, `androidApp`, and `iosApp`.
- Keep `android/app` building and publishing.
- Add an iOS compile job on a macOS runner.
- Add `GoogleService-Info.plist` outside version control, the same way
  `google-services.json` is handled.

Done when both shells launch and call `GET /lms/health`.

## Phase 1 — shared data

Status: pending

Convert these to shared Kotlin. The JSON field names stay the same.

Models:

- `data/Model/LmsModels.java`
- `data/Model/DataClass.kt`
- `data/Model/CommunityModels.kt`
- `data/Model/ProgrammeItem.java`
- `data/Model/Story.java`
- `data/Model/StoryBucket.java`
- `data/Model/ChatNotificationRequest.java`
- `data/Model/DiditSessionRequest.java`
- `data/Model/DiditSessionResponse.java`

API:

- `data/remote/ApiClient.java`
- `Interfaces/LmsApiService.java`
- `Interfaces/NotificationApiService.java`
- `Interfaces/InquiryApiService.java`
- `Interfaces/MediaApiService.java`
- `data/remote/ProgrammesDataSource.java`
- `data/remote/LmsEventsDataSource.kt`
- `data/remote/LmsTracksPagingSource.kt`

Rules that can move early:

- `Utils/Roles.java`
- `Utils/VerifiedRolePolicy.java`
- `Utils/UnreadTotals.java`
- `Utils/MentorRatingFormat.java`

Replace Retrofit with Ktor in shared code. Keep the same URLs, bearer token, and
response envelopes.

Done when Android and a simple iOS screen load the school catalog and `/lms/me`.

## Phase 2 — account and catalog

Status: pending

Auth:

- `Auth/LoginSignUpActivity.java`
- `Auth/Fragments/LoginFragment.java`
- `Auth/Fragments/SignUpFragment.java`
- `Auth/ForgotPasswordActivity.java`
- `VerifyEmailActivity.java`
- `Auth/GoogleAuthHelper.kt`
- `Auth/FacebookAuthHelper.kt`
- `IntroActivity.java`
- `LauncherActivity.kt`

Home and schools:

- `Fragments/BaseFragments/HomeFragment.java`
- `SchoolsListActivity.java`
- `Fragments/BaseFragments/ProfileFragment.java`
- `Fragments/BaseFragments/SettingsFragment.java`
- `ProfileActivity.java`
- `EditProfileActivity.java`
- `AllCoursesActivity.java`
- `AllProgrammesActivity.java`
- `AllMentorsActivity.java`
- `AllSchedulesActivity.java`
- `ViewAllActivity.java`

Firebase on iOS needs a multiplatform wrapper or thin native adapters for Auth,
Realtime Database, and Firestore. If the iOS app offers Google sign-in, it also
offers Sign in with Apple.

Done when a user can sign in, switch school, and open the course list on both
platforms.

## Phase 3 — learning

Status: pending

- `TrackLearnActivity.java`
- `ChapterLearnActivity.java`
- `CourseIdeActivity.java`
- `data/Repository/LmsOfflineRepository.kt`
- `data/Repository/LmsCacheBridge.kt`
- `data/Repository/CoursesRepository.kt`
- `Utils/LmsStudySync.kt`
- `Utils/LmsDocumentUploader.java`
- `Worker/LmsStudySyncWorker.kt`
- `DataBase/AppDatabase.kt`
- `data/local/Dao/LmsCacheDao.kt`
- `data/local/Entity/LmsCacheEntities.kt`

PDF viewing, video playback, and the course IDE stay platform-specific until a
shared viewer is proven. Offline cache shapes can be shared first. Room on
Android can later move to Room KMP, with a migration from `main_database`.

Done when an enrolled learner can open a lesson, save progress, and resume
offline on both platforms.

## Phase 4 — social

Status: pending

- `MainActivity.java`
- `Fragments/BaseFragments/ChatFragment.java`
- `Fragments/BaseFragments/CommunitiesFragment.java`
- `Adapters/ChatAdapter.kt`
- `Adapters/ChatRoomAdapter.kt`
- `Adapters/ChatSearchAdapter.java`
- `Adapters/PinnedChatAdapter.kt`
- `Adapters/CommunityAdapter.java`
- `Adapters/CommunityEventAdapter.java`
- `Adapters/CommunityPostAdapter.java`
- `Adapters/StoryAdapter.java`
- `data/Repository/ChatRepository.kt`
- `data/Repository/ChatRoomRepository.kt`
- `data/Repository/CommunityRepository.kt`
- `data/remote/FirebaseRemoteDataSource.kt`
- `CommunityDetailActivity.java`
- `PostDetailActivity.java`
- `CreatePostActivity.java`
- `CreateCommunityActivity.java`
- `CreateCommunityEventActivity.java`
- `CreateStoryActivity.java`
- `StoryViewerActivity.java`
- `NotificationsActivity.java`
- `CreateEventActivity.java`
- `ViewModel/ChatViewModel.kt`
- `ViewModel/ChatRoomViewModel.kt`
- `ViewModel/EventViewModel.kt`
- `data/local/Dao/ChatMessageDao.kt`
- `data/local/Dao/UserDao.kt`

`MainActivity` becomes the shared shell after these screens exist. Chat also
uses Firebase AI in `ChatRepository.kt`; keep that behind the chat repository.

Done when chat, communities, stories, and notifications work on both platforms.

## Phase 5 — payments

Status: pending

- Replace `PaymentActivity.java` with one shared checkout screen.
- Debug Android uses Paystack.
- Play release uses Google Play Billing.
- iOS uses StoreKit.
- Update `api/src/services/payments/` in the same release.
- Keep web checkout on Paystack.
- Preserve access for purchases made by older Android versions.

Done when a debug build can pay with Paystack, a Play license tester can buy a
course, and an iOS sandbox tester can buy the same course.

## Phase 6 — device features

Status: pending

These stay native, with a shared screen around them:

- Live: `GoLiveActivity.kt`, `LiveViewerActivity.java`,
  `Service/LiveProjectionService.kt`
- PIN: `PinManager.java`, `LockScreenActivity.java`, `SetpinActivity.java`
- KYC: `DiditVerificationHandler.kt`
- Push: `Service/FCMService.java`, `data/remote/NotificationSender.java`
- Mini apps: `MiniAppActivity.java`, `MiniApps.java`
- Updates: `Utils/AppUpdateManager.kt`, `Utils/AppUpdateBottomSheet.kt`,
  `Worker/AppUpdateCheckWorker.kt`, `Worker/AppUpdateDownloadWorker.kt`
- Mentors: `QuestionnaireActivity.java`, `MentorApplicationActivity.java`,
  `MentorBoardActivity.java`, `BookMentor.java`
- Admin: `BannerAdminActivity.java`
- Reminders: `Worker/BookingWorker.kt`, `Worker/EventReminderWorker.kt`,
  `Receivers/BookingsAlarmReceiver.java`, `Receivers/EventReminderReceiver.java`
- Uploads: `data/remote/StorageUploader.java`

The sideloaded APK updater stays Android-only. iOS updates come from the App
Store.

## Phase 7 — retire the Java app

Status: pending

Point the Play listing at the shared Android app only after login, home,
schools, courses, learning, chat, and payments match the current app. Remove
`android/app` after that build has shipped and older installs can update to it.

## Hardest files

Migrate these last within their phase. Each one mixes UI with Firebase, media,
or payments.

| File | Why it is hard |
| --- | --- |
| `Fragments/BaseFragments/ChatFragment.java` | Chat UI, Firestore, camera, notifications |
| `TrackLearnActivity.java` | Lessons, PDF, video, quizzes, payments, offline cache |
| `ProfileActivity.java` | Profile, media, PDF, video, Storage |
| `ChapterLearnActivity.java` | Lesson player, PDF, audio |
| `Fragments/BaseFragments/HomeFragment.java` | Banners, stories, mentors, schools |
| `AllCoursesActivity.java` | Catalog and enrollment |
| `MainActivity.java` | Tabs, roles, FCM token, app links, PIN |
| `data/remote/FirebaseRemoteDataSource.kt` | Realtime Database and Firestore |
| `GoLiveActivity.kt` | Camera, encoder, YouTube RTMPS |

## Release checks

Before each shared Android release:

- Install over the previous APK and confirm login, school, and course data remain.
- Confirm the version code is higher than the installed app.
- Open each existing deep link.
- On a debug build, complete a Paystack checkout.
- On a Play internal-test build, complete a license-tester purchase.
- Confirm an older APK can still enroll in a free course and open a course it
  already owns.

Before the first iOS release:

- Sign in, switch school, open a lesson, and restore a purchase.
- Confirm a course bought on the web opens in the iOS app.
- Submit App Review notes that explain store billing and web purchases.
