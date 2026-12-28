package com.app.nisisiafrica;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.util.Log;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.activity.EdgeToEdge;
import androidx.appcompat.app.AppCompatActivity;
import androidx.lifecycle.ViewModelProvider;
import androidx.recyclerview.widget.RecyclerView;
import androidx.viewpager2.widget.ViewPager2;

import com.app.nisisiafrica.Auth.FacebookAuthHelper;
import com.app.nisisiafrica.Auth.GoogleAuthHelper;
import com.app.nisisiafrica.Auth.GoogleSignInMode;
import com.app.nisisiafrica.Auth.LoginSignUpActivity;
import com.app.nisisiafrica.Utils.Util;
import com.app.nisisiafrica.ViewModel.UserViewModel;
import com.app.nisisiafrica.data.Model.UserData;
import com.tbuonomo.viewpagerdotsindicator.DotsIndicator;

import java.util.Arrays;
import java.util.List;

import kotlin.Unit;

public class IntroActivity extends AppCompatActivity {
    private static final String TAG = "IntroActivity";

    private ViewPager2 viewPager2;
    private TextView btn_next, btn_prev;
    private Button startNow;
    private LinearLayout introAuthPanel;
    private GoogleAuthHelper googleAuthHelper;
    private FacebookAuthHelper facebookAuthHelper;
    private UserViewModel sharedUserViewModel;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        setContentView(R.layout.activity_intro);

        sharedUserViewModel = new ViewModelProvider(this).get(UserViewModel.class);

        ActivityResultLauncher<Intent> googleLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    if (result.getResultCode() == Activity.RESULT_OK) {
                        handleGoogleSignIn(result.getData());
                    }
                }
        );

        googleAuthHelper = new GoogleAuthHelper(this, googleLauncher, BuildConfig.WEB_CLIENT_ID);
        facebookAuthHelper = new FacebookAuthHelper(this);
        facebookAuthHelper.addOnLoginSuccessListener(userData -> {
            finishIntroWithUser(userData);
            return Unit.INSTANCE;
        });
        facebookAuthHelper.addOnLoginErrorListener(exception -> {
            Log.e(TAG, "Facebook login failed", exception);
            Toast.makeText(this, "Facebook sign-in failed. Try again.", Toast.LENGTH_SHORT).show();
            return Unit.INSTANCE;
        });

        viewPager2 = findViewById(R.id.viewPager2);
        DotsIndicator dots_indicator = findViewById(R.id.dots_indicator);
        btn_prev = findViewById(R.id.btn_prev);
        btn_next = findViewById(R.id.btn_next);
        startNow = findViewById(R.id.startNow);
        introAuthPanel = findViewById(R.id.introAuthPanel);

        btn_prev.setTextColor(getColor(R.color.maroon_700));

        int[] layouts = new int[]{
                R.layout.screen_one,
                R.layout.screen_two,
                R.layout.screen_three};

        MyViewPagerAdapter myViewPagerAdapter = new MyViewPagerAdapter(this, layouts);
        viewPager2.setAdapter(myViewPagerAdapter);

        viewPager2.registerOnPageChangeCallback(new ViewPager2.OnPageChangeCallback() {
            @Override
            public void onPageSelected(int position) {
                int total = viewPager2.getAdapter().getItemCount();
                btn_prev.setVisibility(position == 0 ? View.GONE : View.VISIBLE);
                btn_next.setVisibility(position == total - 1 ? View.GONE : View.VISIBLE);
                boolean last = position == total - 1;
                startNow.setVisibility(View.GONE);
                introAuthPanel.setVisibility(last ? View.VISIBLE : View.GONE);
            }
        });

        btn_next.setOnClickListener(v -> {
            int current = viewPager2.getCurrentItem();
            if (current < viewPager2.getAdapter().getItemCount() - 1) {
                viewPager2.setCurrentItem(current + 1, true);
            }
        });

        btn_prev.setOnClickListener(v -> {
            int current = viewPager2.getCurrentItem();
            if (current > 0) {
                viewPager2.setCurrentItem(current - 1, true);
            }
        });

        startNow.setOnClickListener(v -> openLoginSignUp());

        findViewById(R.id.introGoogleBtn).setOnClickListener(v ->
                Util.setClickAnimation(v, () -> googleAuthHelper.signIn()));

        findViewById(R.id.introFacebookBtn).setOnClickListener(v -> {
            List<String> permissions = Arrays.asList("email", "public_profile");
            Util.setClickAnimation(v, () -> facebookAuthHelper.signIn(GoogleSignInMode.LOGIN, permissions));
        });

        findViewById(R.id.introEmailBtn).setOnClickListener(v -> Util.setClickAnimation(v, this::openLoginSignUp));

        dots_indicator.attachTo(viewPager2);
    }

    private void openLoginSignUp() {
        Util.saveState("is-FirstTime", false);
        Intent login = new Intent(IntroActivity.this, LoginSignUpActivity.class);
        String pending = getIntent().getStringExtra(LauncherActivity.EXTRA_PENDING_APP_LINK);
        if (pending != null && !pending.isEmpty()) {
            login.putExtra(LauncherActivity.EXTRA_PENDING_APP_LINK, pending);
        }
        startActivity(login);
        finish();
    }

    private void finishIntroWithUser(UserData userData) {
        Util.saveState("is-FirstTime", false);
        sharedUserViewModel.saveUserData(userData);
        sharedUserViewModel.setUserData(userData);
        Util.navigateToMainScreen(this, MainActivity.class, true);
        finish();
    }

    private void handleGoogleSignIn(Intent data) {
        googleAuthHelper.handleSignInResult(
                data,
                GoogleSignInMode.LOGIN,
                userData -> {
                    finishIntroWithUser(userData);
                    return Unit.INSTANCE;
                },
                exception -> {
                    Log.e(TAG, "Google sign-in failed", exception);
                    Toast.makeText(this,
                            exception.getMessage() != null ? exception.getMessage() : "Sign-in failed",
                            Toast.LENGTH_SHORT).show();
                    return Unit.INSTANCE;
                }
        );
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        facebookAuthHelper.handleActivityResult(requestCode, resultCode, data);
    }

    private static class MyViewPagerAdapter extends RecyclerView.Adapter<MyViewPagerAdapter.ViewHolder> {

        private final LayoutInflater layoutInflater;
        private final int[] layouts;

        public MyViewPagerAdapter(Context context, int[] layouts) {
            this.layoutInflater = LayoutInflater.from(context);
            this.layouts = layouts;
        }

        @Override
        public ViewHolder onCreateViewHolder(ViewGroup parent, int viewType) {
            View view = layoutInflater.inflate(layouts[viewType], parent, false);
            return new ViewHolder(view);
        }

        @Override
        public void onBindViewHolder(ViewHolder holder, int position) {
            // Static layouts
        }

        @Override
        public int getItemCount() {
            return layouts.length;
        }

        @Override
        public int getItemViewType(int position) {
            return position;
        }

        static class ViewHolder extends RecyclerView.ViewHolder {
            public ViewHolder(View itemView) {
                super(itemView);
            }
        }
    }
}