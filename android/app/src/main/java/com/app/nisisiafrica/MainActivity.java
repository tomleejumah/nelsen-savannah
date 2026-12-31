package com.app.nisisiafrica;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.net.Uri;
import android.text.TextUtils;
import android.util.Log;
import android.view.View;
import android.widget.ImageView;
import android.widget.TextView;

import androidx.activity.EdgeToEdge;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.fragment.app.Fragment;
import androidx.fragment.app.FragmentManager;
import androidx.fragment.app.FragmentTransaction;
import androidx.lifecycle.ViewModelProvider;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import com.app.customsnackbarlib.CustomSnackbar;
import com.app.nisisiafrica.Auth.LoginSignUpActivity;
import com.app.nisisiafrica.CreateCommunityActivity;
import com.app.nisisiafrica.EditProfileActivity;
import com.app.nisisiafrica.Fragments.BaseFragments.ChatFragment;
import com.app.nisisiafrica.Fragments.BaseFragments.CommunitiesFragment;
import com.app.nisisiafrica.Fragments.BaseFragments.HomeFragment;
import com.app.nisisiafrica.Fragments.BaseFragments.ProfileFragment;
import com.app.nisisiafrica.NotificationsActivity;
import com.app.nisisiafrica.Interfaces.FirebaseCallback;
import com.app.nisisiafrica.Utils.NotificationCounter;
import com.app.nisisiafrica.Utils.Roles;
import com.app.nisisiafrica.Utils.LocaleHelper;
import com.app.nisisiafrica.Utils.Util;
import com.app.nisisiafrica.ViewModel.UserViewModel;
import com.app.nisisiafrica.Worker.BookingWorker;
import com.app.nisisiafrica.Worker.EventReminderWorker;
import com.app.nisisiafrica.data.Model.CourseItem;
import com.app.nisisiafrica.data.Model.MentorItem;
import com.app.nisisiafrica.data.Model.UserData;
import com.app.nisisiafrica.data.local.Dao.UserDao;
import com.app.nisisiafrica.data.remote.FirebaseRemoteDataSource;
import com.app.nisisiafrica.data.remote.ApiClient;
import com.app.nisisiafrica.data.Model.LmsModels;
import com.bumptech.glide.Glide;
import com.google.android.material.snackbar.Snackbar;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.FirebaseDatabase;
import com.google.firebase.database.ValueEventListener;
import com.google.firebase.messaging.FirebaseMessaging;

import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import java.util.List;
import java.util.concurrent.TimeUnit;

import io.reactivex.rxjava3.android.schedulers.AndroidSchedulers;
import io.reactivex.rxjava3.core.Single;
import io.reactivex.rxjava3.core.SingleEmitter;
import io.reactivex.rxjava3.disposables.CompositeDisposable;
import io.reactivex.rxjava3.disposables.Disposable;
import io.reactivex.rxjava3.schedulers.Schedulers;
import kotlin.Unit;

public class MainActivity extends AppCompatActivity implements HomeFragment.onScrollChangeListener, FirebaseCallback {
    private static final String TAG = "MainActivity";
    private static final String CHANNEL_ID = "nisisi_notifications";
    private static final String STATE_CURRENT_TAB = "state_current_tab";
    private static int REQUEST_CODE_NOTIFICATIONS = 210;

    /** Profile → Message opens MainActivity on chat with these extras. */
    public static final String EXTRA_OPEN_CHAT_ID = "extra_open_chat_id";
    public static final String EXTRA_OPEN_CHAT_OTHER_ID = "extra_open_chat_other_id";
    public static final String EXTRA_OPEN_CHAT_OTHER_NAME = "extra_open_chat_other_name";
    private final CompositeDisposable disposables = new CompositeDisposable();
    private HomeFragment homeFragment;
    private ChatFragment chatFragment;
    private CommunitiesFragment communitiesFragment;
    private ProfileFragment profileFragment;
    private String userRole, currentUser;
    private UserData userData, cachedUserData;
    private UserDao userDao;
    private Intent intent;
    private UserViewModel sharedUserViewModel1;
    private FragmentManager fragmentManager;
    private Fragment currentlyDisplayedFragment = null;
    //todo init viewmodel in application class
    private int currentTabId = R.id.homeFragment;
    private ImageView fabIcon;
    private View bottomBarRow;
    private View fabCard;
    private ImageView navHomeIcon, navGroupsIcon, navChatIcon, navProfileIcon;
    private TextView navHomeLabel, navGroupsLabel, navChatLabel, navProfileLabel;
    private TextView navChatBadge;
    private View btnChatSearchTop, btnChatMoreTop;
    private final com.app.nisisiafrica.Utils.ChatUnreadTracker chatUnreadTracker =
            new com.app.nisisiafrica.Utils.ChatUnreadTracker();
    private View topBarRow;
    private TextView topBarTitle;
    private View btnHomeNotifications;
    private TextView notifCounter;
    private de.hdodenhof.circleimageview.CircleImageView imgDp;
    /** True while a conversation is open inside ChatFragment — hides the create-chat FAB. */
    private boolean chatConversationOpen = false;
    /** Announcements keep top + bottom chrome visible. */
    private boolean keepChatChrome = false;

    private int insetLeft, insetTop, insetRight, insetBottom;

    @Override
    protected void attachBaseContext(Context newBase) {
        super.attachBaseContext(LocaleHelper.wrap(newBase));
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        EdgeToEdge.enable(this);
        setContentView(R.layout.activity_main);

        userDao = App.getUserDao();

        // Check for logged-in user
        FirebaseUser firebaseUser = FirebaseAuth.getInstance().getCurrentUser();
        if (firebaseUser == null) {
            redirectToLogin();
            return;
        }
        currentUser = firebaseUser.getUid();
        Util.saveState(Constants.CURRENT_USER_ID, currentUser);

        requestNotificationPermission();

        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.main), (v, insets) -> {
            Insets systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            insetLeft = systemBars.left;
            insetTop = systemBars.top;
            insetRight = systemBars.right;
            // Edge-to-edge + keyboard: lift content by the larger of nav-bar / IME.
            insetBottom = Math.max(systemBars.bottom, ime.bottom);
            applyMainInsets();
            return insets;
        });

        sharedUserViewModel1 = new ViewModelProvider(this).get(UserViewModel.class);
        intent = getIntent();
        boolean isFromAuth = intent.getBooleanExtra("IS_FROM_AUTH", false);
        if (isFromAuth) {
            //handle fresh data
            sharedUserViewModel1.fetchingCurrentUserDataFromDB(currentUser).observe(this, this::handleFreshUserData);
        } else handleCachedUser();

        fragmentManager = getSupportFragmentManager();
        // Dark-mode toggle recreates the activity. FragmentManager restores the
        // previous fragments — adding them again stacks a second Home on top.
        resolveFragments(savedInstanceState);
//TODO: show dialog fragment once everyday  new FullscreenDialogFragment(this).show();

        setupBlurBars();
        setupBottomNav();
        syncChromeToVisibleFragment();
        // After initial tab so notification navigation isn't overwritten by home select.
        handleOpenChatIntent(getIntent());
        handleLiveNotificationIntent(getIntent());
        handlePendingAppLink(getIntent());

        //fcm init
        initFCM();

        getUserBookedDates(this);

        // Check for app update from server
    }

    /**
     * Binds the four tab fragments. On a cold start we create + preload them;
     * after a config change (e.g. dark-mode toggle) we reuse the ones the
     * FragmentManager already restored so we never stack duplicates.
     */
    private void resolveFragments(Bundle savedInstanceState) {
        if (savedInstanceState == null) {
            homeFragment = new HomeFragment();
            communitiesFragment = new CommunitiesFragment();
            chatFragment = new ChatFragment();
            profileFragment = new ProfileFragment();

            FragmentTransaction ft = fragmentManager.beginTransaction();
            ft.add(R.id.fragmentContainer, homeFragment, "HOME_FRAGMENT");
            ft.add(R.id.fragmentContainer, communitiesFragment, "COMMUNITIES_FRAGMENT");
            ft.add(R.id.fragmentContainer, chatFragment, "CHAT_FRAGMENT");
            ft.add(R.id.fragmentContainer, profileFragment, "PROFILE_FRAGMENT");
            ft.hide(communitiesFragment);
            ft.hide(chatFragment);
            ft.hide(profileFragment);
            ft.commitNow();
            currentlyDisplayedFragment = homeFragment;
            currentTabId = R.id.homeFragment;
            return;
        }

        homeFragment = (HomeFragment) fragmentManager.findFragmentByTag("HOME_FRAGMENT");
        communitiesFragment = (CommunitiesFragment) fragmentManager.findFragmentByTag("COMMUNITIES_FRAGMENT");
        chatFragment = (ChatFragment) fragmentManager.findFragmentByTag("CHAT_FRAGMENT");
        profileFragment = (ProfileFragment) fragmentManager.findFragmentByTag("PROFILE_FRAGMENT");
        if (homeFragment == null) homeFragment = new HomeFragment();
        if (communitiesFragment == null) communitiesFragment = new CommunitiesFragment();
        if (chatFragment == null) chatFragment = new ChatFragment();
        if (profileFragment == null) profileFragment = new ProfileFragment();

        Fragment restoredVisible = findVisibleTabFragment();
        int restoredTab = savedInstanceState.getInt(
                STATE_CURRENT_TAB,
                restoredVisible != null ? tabIdForFragment(restoredVisible) : R.id.homeFragment
        );
        Fragment target = fragmentForTab(restoredTab);
        if (target == null) target = restoredVisible != null ? restoredVisible : homeFragment;
        normalizeVisibleTab(target);
    }

    private void replaceFragment(Fragment fragmentToShow) {
        if (fragmentToShow == null) return;
        normalizeVisibleTab(fragmentToShow);
        syncChromeToVisibleFragment();
    }

    /**
     * Ensures exactly one root tab is visible. This is deliberately stricter
     * than hiding only the previously selected tab so a config/theme restore
     * can never leave two restored fragments competing for nav focus.
     */
    private void normalizeVisibleTab(Fragment fragmentToShow) {
        FragmentTransaction ft = fragmentManager.beginTransaction();
        Fragment[] tabs = new Fragment[]{homeFragment, communitiesFragment, chatFragment, profileFragment};
        for (Fragment tab : tabs) {
            if (tab == null || tab == fragmentToShow || !tab.isAdded()) continue;
            ft.hide(tab);
        }
        if (fragmentToShow.isAdded()) {
            ft.show(fragmentToShow);
        } else {
            ft.add(R.id.fragmentContainer, fragmentToShow, tagFor(fragmentToShow));
        }
        ft.commitNowAllowingStateLoss();
        currentlyDisplayedFragment = fragmentToShow;
        currentTabId = tabIdForFragment(fragmentToShow);
        View shown = fragmentToShow.getView();
        if (shown != null) {
            shown.setAlpha(0.86f);
            shown.setTranslationX(shown.getWidth() * 0.04f);
            shown.animate()
                    .alpha(1f)
                    .translationX(0f)
                    .setDuration(280)
                    .setInterpolator(new android.view.animation.DecelerateInterpolator(1.4f))
                    .start();
        }
    }

    private Fragment fragmentForTab(int tabId) {
        if (tabId == R.id.homeFragment) return homeFragment;
        if (tabId == R.id.communitiesFragment) return communitiesFragment;
        if (tabId == R.id.chatFragment) return chatFragment;
        if (tabId == R.id.profileFragment) return profileFragment;
        return null;
    }

    private int tabIdForFragment(Fragment fragment) {
        if (fragment == communitiesFragment) return R.id.communitiesFragment;
        if (fragment == chatFragment) return R.id.chatFragment;
        if (fragment == profileFragment) return R.id.profileFragment;
        return R.id.homeFragment;
    }

    private Fragment findVisibleTabFragment() {
        Fragment[] tabs = new Fragment[]{homeFragment, communitiesFragment, chatFragment, profileFragment};
        for (Fragment tab : tabs) {
            if (tab != null && tab.isAdded() && !tab.isHidden()) return tab;
        }
        return null;
    }

    /** The fragment actually on screen is the single source of truth for nav chrome. */
    private void syncChromeToVisibleFragment() {
        Fragment visible = findVisibleTabFragment();
        if (visible == null) visible = currentlyDisplayedFragment;
        if (visible == null) visible = homeFragment;
        currentlyDisplayedFragment = visible;
        currentTabId = tabIdForFragment(visible);
        applyNavSelection(currentTabId);
        applyTopBarContext(currentTabId);
        applyFabContext(currentTabId);
    }

    private String tagFor(Fragment f) {
        if (f == homeFragment) return "HOME_FRAGMENT";
        if (f == communitiesFragment) return "COMMUNITIES_FRAGMENT";
        if (f == chatFragment) return "CHAT_FRAGMENT";
        if (f == profileFragment) return "PROFILE_FRAGMENT";
        return f.getClass().getSimpleName();
    }
    private void initFCM() {
        // Reconcile the current installation token on every authenticated app
        // start. A one-time local flag becomes stale after reinstall, token
        // rotation, account switching, or a failed RTDB write.
        FirebaseMessaging.getInstance().getToken()
                .addOnSuccessListener(token -> {
                    FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
                    if (user == null || TextUtils.isEmpty(token)) return;

                    FirebaseDatabase.getInstance()
                            .getReference("Tokens")
                            .child(user.getUid())
                            .setValue(token)
                            .addOnFailureListener(error ->
                                    Log.w(TAG, "Could not register notification token", error)
                            );
                })
                .addOnFailureListener(error ->
                        Log.w(TAG, "Could not obtain notification token", error)
                );
    }

    /** Translucent (blurred) bottom + top bars — keep blur; do not hide on scroll. */
    private void setupBlurBars() {
        bottomBarRow = findViewById(R.id.bottomBarRow);
        fabCard = findViewById(R.id.fabCard);
        fabIcon = findViewById(R.id.fabIcon);
        topBarRow = findViewById(R.id.topBarRow);
        topBarTitle = findViewById(R.id.homeTopTitle);
        btnHomeNotifications = findViewById(R.id.btnHomeNotifications);
        btnChatSearchTop = findViewById(R.id.btnChatSearchTop);
        btnChatMoreTop = findViewById(R.id.btnChatMoreTop);
        btnChatSearchTop.setOnClickListener(v -> {
            if (chatFragment != null) chatFragment.toggleChatSearch();
        });
        btnChatMoreTop.setOnClickListener(v -> {
            if (chatFragment != null) chatFragment.showChatMenu(v);
        });
        notifCounter = findViewById(R.id.notifCounter);
        imgDp = findViewById(R.id.imgDp);

        eightbitlab.com.blurview.BlurTarget target = findViewById(R.id.blurTarget);
        eightbitlab.com.blurview.BlurView navBlur = findViewById(R.id.navBlur);
        eightbitlab.com.blurview.BlurView topBlur = findViewById(R.id.topBarRow);
        View topBarInner = findViewById(R.id.topBarInner);
        int overlay = ContextCompat.getColor(this, R.color.blur_overlay);
        try {
            navBlur.setupWith(target).setBlurRadius(22f).setOverlayColor(overlay);
            topBlur.setupWith(target).setBlurRadius(18f).setOverlayColor(overlay);
        } catch (Exception e) {
            Log.w(TAG, "Blur setup failed; falling back to solid bars", e);
            int solid = ContextCompat.getColor(this, R.color.surface_card);
            navBlur.setBackgroundColor(solid);
            topBlur.setBackgroundColor(solid);
        }
        // Pad the glass bar itself (BlurView often swallows child inset listeners).
        ViewCompat.setOnApplyWindowInsetsListener(topBlur, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.statusBars());
            v.setPadding(bars.left, bars.top, bars.right, 0);
            return insets;
        });
        ViewCompat.requestApplyInsets(topBlur);
        if (topBarInner != null) {
            topBarInner.setPadding(dp(16), dp(10), dp(16), dp(10));
        }

        if (btnHomeNotifications != null) {
            btnHomeNotifications.setOnClickListener(v ->
                    startActivity(new Intent(this, NotificationsActivity.class)));
        }
        if (imgDp != null) {
            imgDp.setOnClickListener(v -> navigateToProfileTab());
        }
        bindTopAvatar();
        startNotificationBadge();
    }

    private void bindTopAvatar() {
        if (imgDp == null) return;
        sharedUserViewModel1.getUserData().observe(this, user -> {
            if (user == null) return;
            String url = user.getPhotoUrl();
            if (!TextUtils.isEmpty(url)) {
                Glide.with(this).load(url).placeholder(R.drawable.ic_person).into(imgDp);
            }
        });
    }

    private void startNotificationBadge() {
        NotificationCounter.startListening(count -> {
            if (notifCounter == null) return;
            if (count > 0) {
                notifCounter.setVisibility(View.VISIBLE);
                notifCounter.setText(count > 99 ? "99+" : String.valueOf(count));
            } else {
                notifCounter.setVisibility(View.GONE);
            }
        });
    }

    /** Titles + trailing actions for the shared glass top bar (Home / Groups / Chat / Profile). */
    private void applyTopBarContext(int tabId) {
        if (topBarRow == null || topBarTitle == null) return;
        if (chatConversationOpen && !keepChatChrome && tabId == R.id.chatFragment) {
            topBarRow.setVisibility(View.GONE);
            return;
        }
        topBarRow.setVisibility(View.VISIBLE);
        int chatActions = (tabId == R.id.chatFragment && !chatConversationOpen) ? View.VISIBLE : View.GONE;
        if (btnChatSearchTop != null) btnChatSearchTop.setVisibility(chatActions);
        if (btnChatMoreTop != null) btnChatMoreTop.setVisibility(chatActions);
        if (tabId == R.id.homeFragment) {
            topBarTitle.setText(R.string.app_name);
            if (btnHomeNotifications != null) btnHomeNotifications.setVisibility(View.VISIBLE);
            if (imgDp != null) imgDp.setVisibility(View.GONE);
        } else if (tabId == R.id.communitiesFragment) {
            topBarTitle.setText(R.string.topbar_groups);
            if (btnHomeNotifications != null) btnHomeNotifications.setVisibility(View.VISIBLE);
            if (imgDp != null) imgDp.setVisibility(View.GONE);
        } else if (tabId == R.id.chatFragment) {
            topBarTitle.setText(R.string.topbar_messages);
            if (btnHomeNotifications != null) btnHomeNotifications.setVisibility(View.GONE);
            if (imgDp != null) imgDp.setVisibility(View.GONE);
        } else if (tabId == R.id.profileFragment) {
            topBarTitle.setText(R.string.topbar_profile);
            if (btnHomeNotifications != null) btnHomeNotifications.setVisibility(View.GONE);
            if (imgDp != null) imgDp.setVisibility(View.GONE);
        }
    }

    private void setupBottomNav() {
        navHomeIcon = findViewById(R.id.navHomeIcon);
        navGroupsIcon = findViewById(R.id.navGroupsIcon);
        navChatIcon = findViewById(R.id.navChatIcon);
        navChatBadge = findViewById(R.id.navChatBadge);
        navProfileIcon = findViewById(R.id.navProfileIcon);
        navHomeLabel = findViewById(R.id.navHomeLabel);
        navGroupsLabel = findViewById(R.id.navGroupsLabel);
        navChatLabel = findViewById(R.id.navChatLabel);
        navProfileLabel = findViewById(R.id.navProfileLabel);

        findViewById(R.id.homeFragment).setOnClickListener(v -> selectTab(R.id.homeFragment, true));
        findViewById(R.id.communitiesFragment).setOnClickListener(v -> selectTab(R.id.communitiesFragment, true));
        findViewById(R.id.chatFragment).setOnClickListener(v -> selectTab(R.id.chatFragment, true));
        chatUnreadTracker.start(currentUser, total -> {
            if (navChatBadge == null) return;
            String label = com.app.nisisiafrica.Utils.UnreadTotals.label(total);
            navChatBadge.setText(label);
            navChatBadge.setVisibility(label.isEmpty() ? View.GONE : View.VISIBLE);
        });
        findViewById(R.id.profileFragment).setOnClickListener(v -> selectTab(R.id.profileFragment, true));
        findViewById(R.id.fabCard).setOnClickListener(v -> onContextualFabClicked());
    }

    private void selectTab(int tabId, boolean switchFragment) {
        Fragment target = fragmentForTab(tabId);
        if (target == null) return;
        if (switchFragment) {
            replaceFragment(target);
        } else {
            syncChromeToVisibleFragment();
        }
    }

    private void applyFabContext(int tabId) {
        if (fabCard == null || fabIcon == null) return;
        boolean hiddenForConversation =
                tabId == R.id.chatFragment && chatConversationOpen && !keepChatChrome;
        // Main FAB is useful only where the tab itself needs a global action.
        // Home mentees use Add status / Enroll Schools, group posting happens inside
        // the opened group, and Profile has no global create action.
        boolean hiddenForMenteeHome = tabId == R.id.homeFragment && !isMentorOrAdmin();
        boolean hiddenForMenteeGroups = tabId == R.id.communitiesFragment && !isMentorOrAdmin();
        boolean hiddenForProfile = tabId == R.id.profileFragment;
        boolean hideFab = hiddenForConversation || hiddenForMenteeHome
                || hiddenForMenteeGroups || hiddenForProfile;
        fabCard.setVisibility(hideFab ? View.GONE : View.VISIBLE);
        com.app.nisisiafrica.Utils.AssistantOverlay.setSuppressed(
                this, tabId == R.id.chatFragment);
        if (tabId == R.id.chatFragment) {
            fabIcon.setImageResource(R.drawable.ic_add);
            fabCard.setContentDescription("New chat");
        } else if (tabId == R.id.communitiesFragment) {
            fabIcon.setImageResource(R.drawable.ic_add);
            fabCard.setContentDescription("Create post");
        } else {
            fabIcon.setImageResource(R.drawable.ic_add);
            fabCard.setContentDescription("Create");
        }
    }

    private void applyNavSelection(int tabId) {
        int active = ContextCompat.getColor(this, R.color.maroon_700);
        int inactive = ContextCompat.getColor(this, R.color.muted);
        tintNav(navHomeIcon, navHomeLabel, tabId == R.id.homeFragment, active, inactive);
        tintNav(navGroupsIcon, navGroupsLabel, tabId == R.id.communitiesFragment, active, inactive);
        tintNav(navChatIcon, navChatLabel, tabId == R.id.chatFragment, active, inactive);
        tintNav(navProfileIcon, navProfileLabel, tabId == R.id.profileFragment, active, inactive);
    }

    private void tintNav(ImageView icon, TextView label, boolean selected, int active, int inactive) {
        int color = selected ? active : inactive;
        if (icon != null) icon.setColorFilter(color);
        if (label != null) label.setTextColor(color);
    }

    private void applyMainInsets() {
        View main = findViewById(R.id.main);
        if (main == null) return;
        // Top stays 0 so content + glass draw under the status bar; blur absorbs insets.
        main.setPadding(insetLeft, 0, insetRight, insetBottom);
    }

    public void openAssistantChat() {
        if (chatFragment == null) return;
        selectTab(R.id.chatFragment, true);
        chatFragment.openAssistantChat();
    }

    /** Called by ChatFragment when entering/leaving a conversation.
     *  Announcements and the assistant keep the bottom nav so users can switch tabs. */
    public void setChatConversationOpen(boolean open) {
        setChatConversationOpen(open, false);
    }

    public void setChatConversationOpen(boolean open, boolean keepBottomNav) {
        chatConversationOpen = open;
        keepChatChrome = open && keepBottomNav;
        if (bottomBarRow != null) {
            boolean hide = open && !keepBottomNav;
            bottomBarRow.setVisibility(hide ? View.GONE : View.VISIBLE);
        }
        applyTopBarContext(currentTabId);
        applyFabContext(currentTabId);
        applyMainInsets();
    }

    private void onContextualFabClicked() {
        if (currentTabId == R.id.homeFragment) {
            if (isMentorOrAdmin()) {
                homeFragment.showCreateSheet();
            } else {
                showMenteeHomeFabSheet();
            }
        } else if (currentTabId == R.id.communitiesFragment) {
            showAddPostPicker();
        } else if (currentTabId == R.id.chatFragment) {
            if (!chatConversationOpen) {
                chatFragment.showNewChatPicker();
            }
        } else if (currentTabId == R.id.profileFragment) {
            Intent i = new Intent(this, EditProfileActivity.class);
            i.putExtra(Constants.CURRENT_USER_ID, Util.getState(Constants.CURRENT_USER_ID, ""));
            startActivity(i);
        }
    }

    /** Mentee center FAB: add a status or enroll in schools. */
    private void showMenteeHomeFabSheet() {
        com.google.android.material.bottomsheet.BottomSheetDialog sheet =
                new com.google.android.material.bottomsheet.BottomSheetDialog(this);
        android.widget.LinearLayout root = new android.widget.LinearLayout(this);
        root.setOrientation(android.widget.LinearLayout.VERTICAL);
        int pad = Math.round(20 * getResources().getDisplayMetrics().density);
        root.setPadding(pad, pad, pad, pad);

        android.widget.TextView title = new android.widget.TextView(this);
        title.setText("Quick actions");
        title.setTextSize(18f);
        title.setTypeface(title.getTypeface(), android.graphics.Typeface.BOLD);
        title.setPadding(0, 0, 0, pad / 2);
        root.addView(title);

        android.widget.TextView addStatus = new android.widget.TextView(this);
        addStatus.setText("Add status");
        addStatus.setTextSize(16f);
        addStatus.setPadding(0, pad / 2, 0, pad / 2);
        addStatus.setOnClickListener(v -> {
            sheet.dismiss();
            startActivity(new Intent(this, CreateStoryActivity.class));
        });
        root.addView(addStatus);

        android.widget.TextView enroll = new android.widget.TextView(this);
        enroll.setText("Enroll in new schools");
        enroll.setTextSize(16f);
        enroll.setPadding(0, pad / 2, 0, pad / 2);
        enroll.setOnClickListener(v -> {
            sheet.dismiss();
            startActivity(new Intent(this, SchoolsListActivity.class));
        });
        root.addView(enroll);

        sheet.setContentView(root);
        sheet.show();
    }

    /** Groups FAB: create a post in a community the user has joined. */
    private void showAddPostPicker() {
        if (communitiesFragment != null) {
            communitiesFragment.showCreatePostPicker();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleOpenChatIntent(intent);
        handleLiveNotificationIntent(intent);
        handlePendingAppLink(intent);
    }

    private void handleLiveNotificationIntent(Intent intent) {
        if (intent == null || !"live".equals(intent.getStringExtra("type"))) return;
        String eventId = intent.getStringExtra("eventId");
        intent.removeExtra("type");
        if (TextUtils.isEmpty(eventId)) return;
        // Resolve the event through the authenticated API rather than trusting
        // stale notification URLs or bypassing school/course access checks.
        openLiveAppLink(eventId);
    }

    private void handleOpenChatIntent(Intent intent) {
        if (intent == null) return;
        String chatId = intent.getStringExtra(EXTRA_OPEN_CHAT_ID);
        if (TextUtils.isEmpty(chatId) || chatFragment == null) return;
        String otherId = intent.getStringExtra(EXTRA_OPEN_CHAT_OTHER_ID);
        String otherName = intent.getStringExtra(EXTRA_OPEN_CHAT_OTHER_NAME);
        selectTab(R.id.chatFragment, true);
        if ("nelsen_assistant".equals(chatId)) {
            chatFragment.openAssistantChat();
        } else if (TextUtils.isEmpty(otherId)) {
            chatFragment.openNotificationChat(chatId);
        } else {
            chatFragment.openDirectChat(chatId, otherId, otherName);
        }
        intent.removeExtra(EXTRA_OPEN_CHAT_ID);
    }

    private void handlePendingAppLink(Intent source) {
        if (source == null) return;
        String raw = source.getStringExtra(LauncherActivity.EXTRA_PENDING_APP_LINK);
        if (TextUtils.isEmpty(raw) && Intent.ACTION_VIEW.equals(source.getAction()) && source.getData() != null) {
            raw = source.getData().toString();
        }
        if (TextUtils.isEmpty(raw)) {
            raw = getSharedPreferences("nelsen_app_links", MODE_PRIVATE)
                    .getString("pending_url", null);
        }
        if (TextUtils.isEmpty(raw)) return;
        Uri uri = Uri.parse(raw);
        if (!"https".equals(uri.getScheme()) || !"nelsen-savannah.co.ke".equals(uri.getHost())) {
            getSharedPreferences("nelsen_app_links", MODE_PRIVATE)
                    .edit().remove("pending_url").apply();
            return;
        }
        // Do not consume a saved link until the authenticated screen can open it.
        if (FirebaseAuth.getInstance().getCurrentUser() == null) return;
        java.util.List<String> parts = uri.getPathSegments();
        if (parts.size() < 2) return;
        getSharedPreferences("nelsen_app_links", MODE_PRIVATE)
                .edit().remove("pending_url").apply();
        if (parts.size() >= 2 && "live".equals(parts.get(0))) {
            openLiveAppLink(parts.get(1));
            source.removeExtra(LauncherActivity.EXTRA_PENDING_APP_LINK);
            return;
        }
        if (parts.size() >= 2 && "chats".equals(parts.get(0))
                && "announcements".equals(parts.get(1))) {
            selectTab(R.id.chatFragment, true);
            chatFragment.openAnnouncementChat();
            source.removeExtra(LauncherActivity.EXTRA_PENDING_APP_LINK);
            return;
        }
        if (parts.size() >= 3 && "posts".equals(parts.get(0))) {
            Intent post = new Intent(this, PostDetailActivity.class);
            post.putExtra(PostDetailActivity.EXTRA_COMMUNITY_ID, parts.get(1));
            post.putExtra(PostDetailActivity.EXTRA_POST_ID, parts.get(2));
            startActivity(post);
            source.removeExtra(LauncherActivity.EXTRA_PENDING_APP_LINK);
            return;
        }
        if (parts.size() >= 2 && "stories".equals(parts.get(0))) {
            Intent story = new Intent(this, StoryViewerActivity.class);
            story.putExtra(StoryViewerActivity.EXTRA_STORY_ID, parts.get(1));
            startActivity(story);
            source.removeExtra(LauncherActivity.EXTRA_PENDING_APP_LINK);
            return;
        }
        if (parts.size() >= 2 && "courses".equals(parts.get(0))) {
            Intent course = new Intent(this, TrackLearnActivity.class);
            course.putExtra(TrackLearnActivity.EXTRA_TRACK_ID, parts.get(1));
            startActivity(course);
            source.removeExtra(LauncherActivity.EXTRA_PENDING_APP_LINK);
            return;
        }
        if (parts.size() >= 2 && "schools".equals(parts.get(0))) {
            Intent school;
            if (getResources().getConfiguration().smallestScreenWidthDp >= 600) {
                school = new Intent(this, SchoolsListActivity.class);
                school.putExtra(AllCoursesActivity.EXTRA_SCHOOL_ID, parts.get(1));
            } else {
                school = new Intent(this, AllCoursesActivity.class);
                school.putExtra(AllCoursesActivity.EXTRA_SCHOOL_ID, parts.get(1));
            }
            startActivity(school);
            source.removeExtra(LauncherActivity.EXTRA_PENDING_APP_LINK);
            return;
        }
        if (parts.size() >= 2 && "groups".equals(parts.get(0))) {
            Intent group = new Intent(this, CommunityDetailActivity.class);
            group.putExtra(CommunityDetailActivity.EXTRA_COMMUNITY_ID, parts.get(1));
            startActivity(group);
            source.removeExtra(LauncherActivity.EXTRA_PENDING_APP_LINK);
        }
    }

    private void openLiveAppLink(String eventId) {
        if (TextUtils.isEmpty(eventId)) return;
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null) return;
        user.getIdToken(false).addOnSuccessListener(token ->
                com.app.nisisiafrica.data.remote.ApiClient.getLmsService()
                        .publicHubEvent("Bearer " + token.getToken(), eventId)
                        .enqueue(new retrofit2.Callback<com.app.nisisiafrica.data.Model.LmsModels.HubEventEnvelope>() {
                            @Override
                            public void onResponse(
                                    retrofit2.Call<com.app.nisisiafrica.data.Model.LmsModels.HubEventEnvelope> call,
                                    retrofit2.Response<com.app.nisisiafrica.data.Model.LmsModels.HubEventEnvelope> response) {
                                com.app.nisisiafrica.data.Model.LmsModels.HubEventDto event =
                                        response.body() != null && response.body().data != null
                                                ? response.body().data.event : null;
                                if (!response.isSuccessful() || event == null) {
                                    android.widget.Toast.makeText(MainActivity.this,
                                            "This live session is unavailable or you do not have access.",
                                            android.widget.Toast.LENGTH_LONG).show();
                                    return;
                                }
                                Intent viewer = new Intent(MainActivity.this, LiveViewerActivity.class)
                                        .putExtra(LiveViewerActivity.EXTRA_TITLE, event.title)
                                        .putExtra(LiveViewerActivity.EXTRA_EVENT_ID, event.eventId)
                                        .putExtra(LiveViewerActivity.EXTRA_YOUTUBE_URL, event.meetingLink)
                                        .putExtra(LiveViewerActivity.EXTRA_LIVE_STATUS, event.liveStatus)
                                        .putExtra(LiveViewerActivity.EXTRA_LIVE_AVAILABILITY, event.liveAvailability);
                                startActivity(viewer);
                            }

                            @Override
                            public void onFailure(
                                    retrofit2.Call<com.app.nisisiafrica.data.Model.LmsModels.HubEventEnvelope> call,
                                    Throwable t) {
                                android.widget.Toast.makeText(MainActivity.this,
                                        "Could not open live session.",
                                        android.widget.Toast.LENGTH_LONG).show();
                            }
                        }));
    }

    private boolean isMentorOrAdmin() {
        // The account-wide Firebase role may not match the role in the
        // currently selected school. Keep staff-only FABs school-scoped.
        return Roles.canCreate(Roles.current());
    }

    private void syncActiveSchoolRole() {
        FirebaseUser current = FirebaseAuth.getInstance().getCurrentUser();
        if (current == null) return;
        final String verifiedUid = current.getUid();
        // Keep the last verified role for this account while /lms/me refreshes.
        // A different account still starts from Mentee because the cache is UID-scoped.
        if (fragmentManager != null) syncChromeToVisibleFragment();
        current.getIdToken(false).addOnSuccessListener(token ->
                ApiClient.getLmsService().me("Bearer " + token.getToken())
                        .enqueue(new retrofit2.Callback<LmsModels.MeEnvelope>() {
                            @Override
                            public void onResponse(
                                    retrofit2.Call<LmsModels.MeEnvelope> call,
                                    retrofit2.Response<LmsModels.MeEnvelope> response) {
                                if (isFinishing() || isDestroyed()) return;
                                FirebaseUser now = FirebaseAuth.getInstance().getCurrentUser();
                                if (now == null || !verifiedUid.equals(now.getUid())) return;
                                LmsModels.MeEnvelope body = response.body();
                                if (!response.isSuccessful() || body == null || !body.ok || body.data == null) return;
                                Object payloadUid = body.data.get("uid");
                                if (!(payloadUid instanceof String) || !verifiedUid.equals(payloadUid)) return;
                                Object global = body.data.get("globalRole");
                                if (!(global instanceof String)) global = body.data.get("role");
                                Object school = body.data.get("activeSchoolRole");
                                Object schoolId = body.data.get("activeSchoolId");
                                if (global instanceof String && school instanceof String) {
                                    Roles.storeVerifiedRoles(
                                            verifiedUid,
                                            (String) global,
                                            (String) school,
                                            schoolId instanceof String ? (String) schoolId : "");
                                    userRole = Roles.current();
                                    Util.saveState(Constants.USER_ROLE, userRole);
                                    if (fragmentManager != null) syncChromeToVisibleFragment();
                                }
                            }
                            @Override
                            public void onFailure(
                                    retrofit2.Call<LmsModels.MeEnvelope> call, Throwable error) {
                                // Keep the last verified role for this UID and school.
                                // The API still gates any actual staff operation.
                            }
                        }));
    }

    private void handleFreshUserData(UserData userData) {
        if (userData == null) {
            Log.w(TAG, "handleFreshUserData received null local userData, syncing from remote...");
            syncUserDataFromRemote();
            return;
        }
        userRole = userData.getUserRole();

        if (TextUtils.isEmpty(userRole)) {
            DatabaseReference roleRef = FirebaseDatabase.getInstance().getReference("roles/" + currentUser);
            Disposable disposable = Single.create((SingleEmitter<DataSnapshot> emitter) ->
                            roleRef.addListenerForSingleValueEvent(new ValueEventListener() {
                                @Override
                                public void onDataChange(@NonNull DataSnapshot snapshot) {
                                    emitter.onSuccess(snapshot);
                                }

                                @Override
                                public void onCancelled(@NonNull DatabaseError error) {
                                    emitter.onError(error.toException());
                                }
                            })).subscribeOn(Schedulers.io())
                    .observeOn(AndroidSchedulers.mainThread())
                    .subscribe(
                            snapshot -> {
                                String assignedRole = snapshot.getValue(String.class);
                                userRole = TextUtils.isEmpty(assignedRole) ? "Mentee" : assignedRole;

                                if (TextUtils.isEmpty(assignedRole)) {
                                    FirebaseDatabase.getInstance().getReference("roles")
                                            .child(currentUser)
                                            .setValue(userRole);
                                }

                                updateUserData(userData);
                            },
                            error -> {
                                Log.e(TAG, "Failed to fetch role", error);
                                userRole = "Mentee"; // Default fallback
                                updateUserData(userData);
                            }
                    );
            disposables.add(disposable);
        } else {
            updateUserData(userData);
        }
    }

    /**
     * Keep MainActivity focused on session/profile hydration.
     * LoginFragment and SignUpFragment own the one-time welcome message; showing
     * it here makes ordinary activity recreation/resume look like a fresh login.
     */
    private void updateUserData(UserData userData) {
        Util.saveState(Constants.USER_ROLE, userRole);
        userData.setUserRole(userRole);
        sharedUserViewModel1.updateUserData(userData);
    }

    public void navigateToHomeTab() {
        selectTab(R.id.homeFragment, true);
    }

    public void navigateToProfileTab() {
        selectTab(R.id.profileFragment, true);
    }

    private void handleCachedUser() {
        boolean keepMeIn = Util.getState("keepMeIn", false);
        long cacheDurationDays = keepMeIn ? 7L : 3L;
        long cacheValidDuration = cacheDurationDays * 24 * 60 * 60 * 1000;
        long lastAppBackground = Util.getState("lastAppBackground", System.currentTimeMillis());
        long currentTime = System.currentTimeMillis();
        boolean cacheExpired = currentTime - lastAppBackground > cacheValidDuration;

        if (cacheExpired) {
            try {
                boolean hasPin = PinManager.hasPin(this, currentUser);
                if (!hasPin || !keepMeIn) {
                    Log.d(TAG, "Cache expired — logging out (hasPin=" + hasPin + ", keepMeIn=" + keepMeIn + ")");
                    logoutAndRedirect();
                    return;
                }
                Log.d(TAG, "Cache expired but PIN + keepMeIn active — refreshing data");
            } catch (Exception e) {
                Log.e(TAG, "PIN check failed during cache expiry", e);
                logoutAndRedirect();
                return;
            }
        }

        syncUserDataFromRemote();
    }

    private void syncUserDataFromRemote() {
        final boolean[] remoteRequested = {false};
        sharedUserViewModel1.fetchingCurrentUserDataFromDB(currentUser).observe(this, localUserData -> {
            if (remoteRequested[0]) return;
            remoteRequested[0] = true;
            FirebaseRemoteDataSource.INSTANCE.getRemoteUserData(currentUser, remoteUserData -> {
                if (remoteUserData != null) {
                    userData = remoteUserData;
                    if (localUserData == null || !localUserData.equals(remoteUserData)) {
                        sharedUserViewModel1.updateUserData(remoteUserData);
                    } else {
                        sharedUserViewModel1.setUserData(localUserData);
                    }
                    Util.saveState(Constants.USER_ROLE, remoteUserData.getUserRole() != null
                            ? remoteUserData.getUserRole() : "Mentee");
                    userRole = remoteUserData.getUserRole();
                } else if (localUserData != null) {
                    userData = localUserData;
                    sharedUserViewModel1.setUserData(localUserData);
                } else {
                    Log.d(TAG, "No local or remote user data — redirecting to login");
                    redirectToLogin();
                }
                return Unit.INSTANCE;
            }, e -> {
                Log.e(TAG, "Remote user fetch failed", e);
                if (localUserData != null) {
                    userData = localUserData;
                    sharedUserViewModel1.setUserData(localUserData);
                } else {
                    redirectToLogin();
                }
                return Unit.INSTANCE;
            });
        });
    }

    private void logoutAndRedirect() {
        String userId = Util.getState(Constants.CURRENT_USER_ID, "");
        // A device token belongs to the currently signed-in account. Remove it
        // before sign-out so account switching cannot deliver notifications to
        // the previous user on this installation.
        if (!TextUtils.isEmpty(userId)) {
            FirebaseDatabase.getInstance()
                    .getReference("Tokens")
                    .child(userId)
                    .removeValue()
                    .addOnFailureListener(error ->
                            Log.w(TAG, "Could not unregister notification token", error)
                    );
        }
        disposables.add(userDao.deleteUserByIdRx(userId)
                .subscribeOn(Schedulers.io())
                .subscribe(
                        () -> Log.d(TAG, "User cache deleted"),
                        error -> Log.e(TAG, "Failed to delete user cache", error)
                ));
        FirebaseRemoteDataSource.INSTANCE.signOutAll(this, () -> {
            LockScreenActivity.AppLockState.lock();
            redirectToLogin();
            return Unit.INSTANCE;
        });
    }

    /** Settings log-out — same path as session expiry. */
    public void performLogout() {
        logoutAndRedirect();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    //todo create multiple channels based with action also migrate them to enum class
    private void requestNotificationPermission() {
        // Channels are independent of the Android 13+ runtime permission and must
        // exist even when the user has already granted notifications.
        createNotificationChannel();
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQUEST_CODE_NOTIFICATIONS);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);

        if (requestCode == REQUEST_CODE_NOTIFICATIONS) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                createNotificationChannel();
            } else {
                CustomSnackbar.show(MainActivity.this, "To receive updates consider " +
                        "enabling notifications", Snackbar.LENGTH_LONG, 4);
            }
        }
    }


    private void createNotificationChannel() {
        CharSequence name = "Nelsen Notifications";
        String description = "Notifications for likes, comments, and messages";
        int importance = NotificationManager.IMPORTANCE_HIGH;

        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, name, importance);
        channel.setDescription(description);

        NotificationManager notificationManager =
                getSystemService(NotificationManager.class);
        notificationManager.createNotificationChannel(channel);
    }

    private void getUserBookedDates(Context context) {
        Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(androidx.work.NetworkType.CONNECTED)
                .setRequiresBatteryNotLow(false)
                .build();

        boolean isMentor = Roles.actsAsMentor(Roles.current());

        PeriodicWorkRequest periodicWorkRequest = new PeriodicWorkRequest.Builder(
                EventReminderWorker.class,
                isMentor ? 1 : 6,
                TimeUnit.HOURS
        ).setConstraints(constraints).build();

        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                "event_reminders",
                ExistingPeriodicWorkPolicy.KEEP,
                periodicWorkRequest);

        // Run once now so reminders are scheduled without waiting for the period.
        WorkManager.getInstance(context).enqueue(
                new androidx.work.OneTimeWorkRequest.Builder(EventReminderWorker.class)
                        .setConstraints(constraints)
                        .build());
    }

    private void saveToDb(UserData userData) {
        disposables.add(userDao.insertUserRx(userData)
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe(
                        () -> Log.d(TAG, "User inserted into DB"),
                        throwable -> Log.e(TAG, "Insert failed", throwable)
                ));
    }

    private void updateDb(UserData userData) {
        disposables.add(userDao.updateUserRx(userData)
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe(
                        () -> Log.d(TAG, "User updated in DB"),
                        throwable -> Log.e(TAG, "Failed to update user in DB", throwable)
                ));
    }

    private void redirectToLogin() {
        startActivity(new Intent(this, LoginSignUpActivity.class));
        finish();
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Refresh after returning from school selection, login continuation
        // or role promotion. The result is UID-scoped, not shared with other
        // accounts that use the same Android device.
        syncActiveSchoolRole();
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        Fragment visible = findVisibleTabFragment();
        outState.putInt(
                STATE_CURRENT_TAB,
                visible != null ? tabIdForFragment(visible) : currentTabId
        );
        super.onSaveInstanceState(outState);
    }

    @Override
    protected void onDestroy() {
        NotificationCounter.stopListening();
        chatUnreadTracker.stop();
        super.onDestroy();
        disposables.clear();
    }

    @Override
    public void onParentScroll(int oldY, int newY) {
        // Bottom bar stays visible; blur/transparency only — no scroll hide.
    }

    @Override
    public void onUserDataReceived(@Nullable UserData fetchedUserData) {


    }

    @Override
    public void onMentorDataFetched(@Nullable MentorItem mentors) {
    }

    @Override
    public void onMentorsIDFetched(@Nullable List<String> mentorIds) {
    }

    @Override
    public void onCoursesFetched(@Nullable List<CourseItem> courses) {
        Log.d(TAG, "onCoursesFetched: ");
    }

    @Override
    public void onMentorsFetched(@NotNull List<@NotNull MentorItem> mentors) {
    }

    @Override
    public void onError(@Nullable Exception e) {
        Log.e(TAG, "Error fetching data...Ru using cached data", e);
    }
}
