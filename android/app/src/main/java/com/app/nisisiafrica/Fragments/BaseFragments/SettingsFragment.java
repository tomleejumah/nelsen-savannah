package com.app.nisisiafrica.Fragments.BaseFragments;

import static android.app.Activity.RESULT_OK;

import android.annotation.SuppressLint;
import android.app.ProgressDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.CompoundButton;
import android.widget.RelativeLayout;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.fragment.app.Fragment;

import com.app.nisisiafrica.Constants;
import com.app.nisisiafrica.DiditVerificationHandler;
import com.app.nisisiafrica.Interfaces.KYCCallBack;
import com.app.nisisiafrica.LockScreenActivity;
import com.app.nisisiafrica.MainActivity;
import com.app.nisisiafrica.PinManager;
import com.app.nisisiafrica.AllProgrammesActivity;
import com.app.nisisiafrica.AppLifecycleObserver;
import com.app.nisisiafrica.BannerAdminActivity;
import com.app.nisisiafrica.BuildConfig;
import com.app.nisisiafrica.R;
import com.app.nisisiafrica.SetpinActivity;
import com.app.nisisiafrica.Utils.LocaleHelper;
import com.app.nisisiafrica.Utils.ThemeManager;
import com.app.nisisiafrica.Utils.Roles;
import com.app.nisisiafrica.Utils.Util;
import com.app.nisisiafrica.data.remote.ApiClient;
import com.app.nisisiafrica.data.remote.FirebaseRemoteDataSource;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.firebase.auth.FirebaseAuth;

import kotlin.Unit;

public class SettingsFragment extends Fragment {
    private static final String URL_LINKEDIN = "https://www.linkedin.com/company/nisisi-africa-org/";
    private static final String URL_INSTAGRAM = "https://www.instagram.com/nisisiafrica_org?igsh=MWo0a3NlbGVlaWptNw==";
    private static final String URL_FACEBOOK = "https://www.facebook.com/nisisiafrica";
    private static final String URL_YOUTUBE = "https://youtube.com/@nisisiafrica_org?si=oV0mIGg3uSOGEMi7";
    // Until the Play listing is live, sharing must point to our browser download page.
    private static final String URL_APP_DOWNLOAD = "https://nelsen-savannah.co.ke/download";
     private DiditVerificationHandler handler;
    private ProgressDialog loadingDialog;
    @SuppressLint("UseSwitchCompatOrMaterialCode")
    private Switch lockSwitch;
    private String uid;
    private CompoundButton.OnCheckedChangeListener lockListener;
    private ActivityResultLauncher<Intent> setPinLauncher;
    private KYCCallBack backendApi =
            ApiClient.getClient().create(KYCCallBack.class);
    public static void rateApp(Context context) {
        try {
            Intent rateIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + context.getPackageName()));
            context.startActivity(rateIntent);
        } catch (ActivityNotFoundException e) {
            Intent rateIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + context.getPackageName()));
            context.startActivity(rateIntent);
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setPinLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    if (result.getResultCode() != RESULT_OK) {
                        lockSwitch.setOnCheckedChangeListener(null);
                        lockSwitch.setChecked(false);
                        lockSwitch.setOnCheckedChangeListener(lockListener);
                        refreshLockAfterRow(getView());
                    } else {
                        LockScreenActivity.AppLockState.setUnlocked(true);
                        LockScreenActivity.AppLockState.markUnlockGrace(2500L);
                        refreshLockAfterRow(getView());
                    }
                }
        );
    }

    @Override
    public View onCreateView(LayoutInflater inflater, ViewGroup container, Bundle savedInstanceState) {
        if (FirebaseAuth.getInstance().getCurrentUser() == null) {
            requireActivity().finish();
            return new View(requireContext());
        }
        uid = FirebaseAuth.getInstance().getCurrentUser().getUid();
        View view = inflater.inflate(R.layout.fragment_settings, container, false);

        lockSwitch = view.findViewById(R.id.lockApp);
        setupDarkModeSwitch(view);

        View shareRow = view.findViewById(R.id.cl_share_app);
        if (shareRow != null) shareRow.setOnClickListener(v -> shareApp());
        View rateRow = view.findViewById(R.id.cl_rate_app);
        if (rateRow != null) {
            // Rating only makes sense once the public store listing exists.
            rateRow.setVisibility(View.GONE);
        }
        view.findViewById(R.id.btn_linkedin).setOnClickListener(v -> openUrlInBrowser(URL_LINKEDIN));
        view.findViewById(R.id.btn_instagram).setOnClickListener(v -> openUrlInBrowser(URL_INSTAGRAM));
        view.findViewById(R.id.btn_youtube).setOnClickListener(v -> openUrlInBrowser(URL_YOUTUBE));
        view.findViewById(R.id.btn_facebook).setOnClickListener(v -> openUrlInBrowser(URL_FACEBOOK));

        TextView langHint = view.findViewById(R.id.tv_language_hint);
        TextView langLabel = view.findViewById(R.id.tv_language_options);
        if (langLabel != null) langLabel.setText(R.string.settings_language);
        if (langHint != null) langHint.setText(LocaleHelper.displayLabel(requireContext()));
        view.findViewById(R.id.cl_language_options).setOnClickListener(v -> showLanguagePicker(langHint));

        RelativeLayout cardVerifyProfile = view.findViewById(R.id.cardVerifyProfile);
        cardVerifyProfile.setVisibility(Roles.isMentee() ? View.GONE : View.VISIBLE);

        View manageBanners = view.findViewById(R.id.tvManageBanners);
        manageBanners.setVisibility(Roles.canManageApp() ? View.VISIBLE : View.GONE);
        manageBanners.setOnClickListener(v ->
                startActivity(new Intent(requireContext(), BannerAdminActivity.class)));

        View certificates = view.findViewById(R.id.tvCertificates);
        if (certificates != null) {
            certificates.setOnClickListener(v ->
                    startActivity(new Intent(requireContext(), com.app.nisisiafrica.CertificatesActivity.class)));
        }
        View schoolDashboard = view.findViewById(R.id.tvSchoolDashboard);
        if (schoolDashboard != null) {
            schoolDashboard.setVisibility(Roles.isSchoolAdmin() || Roles.canManageApp() ? View.VISIBLE : View.GONE);
            schoolDashboard.setOnClickListener(v ->
                    startActivity(new Intent(requireContext(), com.app.nisisiafrica.SchoolDashboardActivity.class)));
        }
        View schoolClasses = view.findViewById(R.id.tvSchoolClasses);
        if (schoolClasses != null) {
            // Hidden until live sessions and the daily register are streamlined.
            schoolClasses.setVisibility(View.GONE);
            schoolClasses.setOnClickListener(v ->
                    startActivity(new Intent(requireContext(), com.app.nisisiafrica.SchoolClassesActivity.class)));
        }
        com.app.nisisiafrica.Utils.SchoolFinances.bind(this, view.findViewById(R.id.tvSchoolFinances));

        handler = new DiditVerificationHandler(
                requireActivity(),
                backendApi,
                s -> {
                    updateVerificationUI(s);
                    return Unit.INSTANCE;
                }
        );
        // Setup loading dialog
        loadingDialog = new ProgressDialog(requireContext());
        loadingDialog.setMessage("Preparing verification...");
        loadingDialog.setCancelable(false);

            handler.checkStatus(s -> {
                updateVerificationUI(s);
                return Unit.INSTANCE;
            });

        view.findViewById(R.id.cardVerifyProfile).setOnClickListener(v -> {
            loadingDialog.show();
            handler.startVerification(() -> {
                loadingDialog.dismiss();
                return Unit.INSTANCE;
            });
        });

        lockListener = (buttonView, isChecked) -> {
            if (isChecked) {
                try {
                    if (PinManager.hasPin(getContext(), uid)) {
                        LockScreenActivity.AppLockState.setUnlocked(true);
                        LockScreenActivity.AppLockState.markUnlockGrace(2500L);
                        Toast.makeText(getContext(), "Lock enabled", Toast.LENGTH_SHORT).show();
                        refreshLockAfterRow(view);
                    } else {
                        setPinLauncher.launch(new Intent(getContext(), SetpinActivity.class));
                    }
                } catch (Exception e) {
                    e.printStackTrace();
                }
            } else {
                try {
                    PinManager.clearPin(getContext(), uid);
                    LockScreenActivity.AppLockState.lock();
                    Toast.makeText(getContext(), "Lock disabled", Toast.LENGTH_SHORT).show();
                    refreshLockAfterRow(view);
                } catch (Exception e) {
                    e.printStackTrace();
                }
            }
        };
        lockSwitch.setOnCheckedChangeListener(null);
        try {
            lockSwitch.setChecked(PinManager.hasPin(getContext(), uid));
        } catch (Exception e) {
            e.printStackTrace();
        }
        lockSwitch.setOnCheckedChangeListener(lockListener);

        setupLockAfterRow(view);

        View logoutRow = view.findViewById(R.id.cl_logout);
        if (logoutRow != null) {
            logoutRow.setOnClickListener(v -> confirmLogout());
        }

        View programmes = view.findViewById(R.id.cl_programmes);
        if (programmes != null) {
            programmes.setOnClickListener(v ->
                    startActivity(new Intent(requireContext(), AllProgrammesActivity.class)));
        }

        TextView tvVersion = view.findViewById(R.id.tv_version);
        if (tvVersion != null) {
            try {
                String name = requireContext().getPackageManager()
                        .getPackageInfo(requireContext().getPackageName(), 0).versionName;
                tvVersion.setText(name != null ? name : BuildConfig.VERSION_NAME);
            } catch (Exception e) {
                tvVersion.setText(BuildConfig.VERSION_NAME);
            }
        }

        return view;
    }

    private void setupLockAfterRow(View view) {
        if (view == null) return;
        View row = view.findViewById(R.id.cl_lock_after);
        TextView hint = view.findViewById(R.id.tv_lock_after_hint);
        refreshLockAfterRow(view);
        if (row != null) {
            row.setOnClickListener(v -> showLockAfterPicker(hint));
        }
    }

    private void refreshLockAfterRow(View view) {
        if (view == null) return;
        View row = view.findViewById(R.id.cl_lock_after);
        TextView hint = view.findViewById(R.id.tv_lock_after_hint);
        boolean enabled = false;
        try {
            enabled = PinManager.hasPin(getContext(), uid);
        } catch (Exception ignored) {}
        if (row != null) row.setVisibility(enabled ? View.VISIBLE : View.GONE);
        if (hint != null) hint.setText(lockAfterLabel(Util.getState(
                AppLifecycleObserver.PREF_LOCK_AFTER_MS,
                AppLifecycleObserver.DEFAULT_LOCK_AFTER_MS)));
    }

    private static String lockAfterLabel(long ms) {
        if (ms <= 0L) return "Immediately";
        if (ms <= 30_000L) return "30 seconds";
        if (ms <= 60_000L) return "1 minute";
        if (ms <= 300_000L) return "5 minutes";
        return "Immediately";
    }

    private void showLockAfterPicker(TextView hint) {
        final String[] labels = {"Immediately", "30 seconds", "1 minute", "5 minutes"};
        final long[] values = {0L, 30_000L, 60_000L, 300_000L};
        long current = Util.getState(
                AppLifecycleObserver.PREF_LOCK_AFTER_MS,
                AppLifecycleObserver.DEFAULT_LOCK_AFTER_MS);
        int checked = 0;
        for (int i = 0; i < values.length; i++) {
            if (values[i] == current) { checked = i; break; }
        }
        new MaterialAlertDialogBuilder(requireContext())
                .setTitle("Lock after")
                .setSingleChoiceItems(labels, checked, (dialog, which) -> {
                    Util.saveState(AppLifecycleObserver.PREF_LOCK_AFTER_MS, values[which]);
                    if (hint != null) hint.setText(labels[which]);
                    dialog.dismiss();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void confirmLogout() {
        new MaterialAlertDialogBuilder(requireContext())
                .setTitle("Log out")
                .setMessage("Are you sure you want to log out?")
                .setPositiveButton("Log out", (d, w) -> {
                    if (getActivity() instanceof MainActivity) {
                        ((MainActivity) getActivity()).performLogout();
                    } else {
                        FirebaseRemoteDataSource.INSTANCE.signOutAll(requireContext(), () -> {
                            LockScreenActivity.AppLockState.lock();
                            startActivity(new Intent(requireContext(),
                                    com.app.nisisiafrica.Auth.LoginSignUpActivity.class));
                            requireActivity().finish();
                            return Unit.INSTANCE;
                        });
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    /**
     * Binds the Dark Mode switch. AppCompat recreates the activity stack when the
     * night mode changes, so the toggle applies immediately; the choice is
     * persisted and re-applied by {@code App.onCreate()} on the next launch.
     */
    @SuppressLint("UseSwitchCompatOrMaterialCode")
    private void setupDarkModeSwitch(View view) {
        Switch darkSwitch = view.findViewById(R.id.darkModeSwitch);
        if (darkSwitch == null) return;
        darkSwitch.setOnCheckedChangeListener(null);
        darkSwitch.setChecked(ThemeManager.isDarkMode());
        darkSwitch.setOnCheckedChangeListener((button, isChecked) -> {
            if (isChecked == ThemeManager.isDarkMode()) return;
            ThemeManager.setDarkMode(isChecked);
        });
    }

    private void shareApp() {
        try {
            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType("text/plain");
            shareIntent.putExtra(Intent.EXTRA_SUBJECT, "Nelsen Savannah");
            String shareMessage = "Download Nelsen Savannah:\n\n" + URL_APP_DOWNLOAD;
            shareIntent.putExtra(Intent.EXTRA_TEXT, shareMessage);
            startActivity(Intent.createChooser(shareIntent, "Share app via"));
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    public void openLinkedIn(View view) {
        openUrlInBrowser(URL_LINKEDIN);
    }

    public void openInstagram(View view) {
        openUrlInBrowser(URL_INSTAGRAM);
    }

    public void openYoutube(View view) {
        openUrlInBrowser(URL_YOUTUBE);
    }

    public void openFacebook(View view) {
        openUrlInBrowser(URL_FACEBOOK);
    }

    private void openUrlInBrowser(String url) {
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setData(Uri.parse(url));
        startActivity(intent);
    }

    @Override
    public void onResume() {
        super.onResume();
        if (handler == null) {
            handler = new DiditVerificationHandler(
                    requireActivity(),
                    backendApi,
                    s -> {
                        updateVerificationUI(s);
                        return Unit.INSTANCE;
                    });
        }
        handler.listenToStatus();
        handler.checkStatus(s -> {
            updateVerificationUI(s);
            return Unit.INSTANCE;
        });
    }

    @Override
    public void onPause() {
        super.onPause();
        if (handler != null) {
            handler.stopListening();
        }
    }

    private void showLanguagePicker(TextView hint) {
        String[] labels = {
                getString(R.string.language_english),
                getString(R.string.language_french),
                getString(R.string.language_swahili)
        };
        String[] tags = {
                LocaleHelper.LANG_EN,
                LocaleHelper.LANG_FR,
                LocaleHelper.LANG_SW
        };
        String current = LocaleHelper.current(requireContext());
        int checked = 0;
        for (int i = 0; i < tags.length; i++) {
            if (tags[i].equals(current)) {
                checked = i;
                break;
            }
        }
        new MaterialAlertDialogBuilder(requireContext())
                .setTitle(R.string.language_picker_title)
                .setSingleChoiceItems(labels, checked, (dialog, which) -> {
                    LocaleHelper.setLanguage(requireActivity(), tags[which]);
                    if (hint != null) hint.setText(LocaleHelper.displayLabel(requireContext()));
                    dialog.dismiss();
                })
                .setNegativeButton(android.R.string.cancel, null)
                .show();
    }

    private void updateVerificationUI(String status) {
        // Didit/Firebase callbacks can arrive after a locale change has recreated
        // the Activity and detached this Fragment's old view.
        View root = getView();
        if (root == null) return;

        root.post(() -> {
            if (!isAdded() || getView() != root) return;

            TextView statusText = root.findViewById(R.id.txtVerificationStatus);
            View verifyCard = root.findViewById(R.id.cardVerifyProfile);
            if (statusText == null || verifyCard == null) return;

            switch (status) {
                case "approved":
                    statusText.setText(" Verified");
                    statusText.setBackgroundResource(R.drawable.badge_background_green);
                    statusText.setTextColor(Color.parseColor("#00AA00"));
                    verifyCard.setEnabled(false);
                    break;
                case "pending":
                    statusText.setText(R.string.settings_pending_review);
                    verifyCard.setEnabled(false);
                    break;
                case "rejected":
                    statusText.setText(R.string.settings_rejected_retry);
                    verifyCard.setEnabled(true);
                    break;
                default:
                    statusText.setText(R.string.settings_not_verified);
                    verifyCard.setEnabled(true);
            }
        });
    }

    @Override
    public void onDestroyView() {
        if (handler != null) {
            handler.cleanup();
            handler = null;
        }
        if (loadingDialog != null) {
            if (loadingDialog.isShowing()) loadingDialog.dismiss();
            loadingDialog = null;
        }
        super.onDestroyView();
    }
}