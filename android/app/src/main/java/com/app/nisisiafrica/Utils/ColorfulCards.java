package com.app.nisisiafrica.Utils;

import android.content.res.ColorStateList;
import android.graphics.Outline;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.cardview.widget.CardView;
import androidx.core.content.ContextCompat;
import androidx.core.widget.ImageViewCompat;

import com.app.nisisiafrica.R;
import com.google.android.material.card.MaterialCardView;

/** Applies the website's card palette to Android content cards. */
public final class ColorfulCards {
    private static final int[] COLORS = {
            R.color.ns_card_coral,
            R.color.ns_card_lime,
            R.color.ns_card_lavender,
            R.color.ns_card_blue,
            R.color.ns_card_pink,
            R.color.ns_card_mint,
            R.color.ns_card_peach
    };

    private ColorfulCards() {}

    public static void apply(View root, int position) {
        apply(root, position, 0);
    }

    public static void apply(View root, int position, int offset) {
        int color = ContextCompat.getColor(root.getContext(),
                COLORS[Math.floorMod(position + offset, COLORS.length)]);
        if (root instanceof CardView) {
            CardView card = (CardView) root;
            card.setCardBackgroundColor(color);
            card.setRadius(dp(root, 24));
            card.setCardElevation(0);
            if (root instanceof MaterialCardView) {
                ((MaterialCardView) root).setStrokeWidth(0);
            }
        } else {
            GradientDrawable fill = shape(root, color, 24);
            GradientDrawable mask = shape(root, 0xFFFFFFFF, 24);
            setBackground(root, new RippleDrawable(
                    ColorStateList.valueOf(0x1F171717), fill, mask));
        }
        styleChildren(root, root, color);
    }

    private static void styleChildren(View root, View view, int color) {
        int id = view.getId();
        if (view instanceof Button || id == R.id.tvUnread || id == R.id.likeBtn) return;
        Object tag = view.getTag();
        if ("ns_preserve".equals(tag)) return;

        int ink = ContextCompat.getColor(view.getContext(), R.color.ns_card_ink);
        int soft = ContextCompat.getColor(view.getContext(), R.color.ns_card_ink_soft);

        if (view != root) {
            if ("ns_chip".equals(tag)) {
                setBackground(view, shape(view, 0x99FFFFFF, 999));
            } else if ("ns_tile".equals(tag)) {
                setBackground(view, shape(view, 0x99FFFFFF, 16));
            } else if ("ns_avatar".equals(tag)) {
                GradientDrawable avatar = shape(view, 0xFFFFFFFF, 999);
                avatar.setShape(GradientDrawable.OVAL);
                setBackground(view, avatar);
            }
        }

        if (view instanceof TextView) {
            boolean secondary = id == R.id.tvCommunityMeta || id == R.id.tv_tutor_description
                    || id == R.id.tvPostBody || id == R.id.tvProgramBlurb
                    || id == R.id.tvLastMsg || id == R.id.tvTime
                    || id == R.id.tvPostMeta || id == R.id.tvEventMeta
                    || id == R.id.tvEventBody || id == R.id.tvSchoolMeta
                    || (id == R.id.tv_tutor_name && root.findViewById(R.id.courseBody) != null);
            ((TextView) view).setTextColor(secondary ? soft : ink);
        } else if (view instanceof ProgressBar) {
            ProgressBar bar = (ProgressBar) view;
            bar.setProgressTintList(ColorStateList.valueOf(ink));
            bar.setProgressBackgroundTintList(ColorStateList.valueOf(0x99FFFFFF));
        } else if (view instanceof ImageView && "ns_icon".equals(tag)) {
            ImageViewCompat.setImageTintList((ImageView) view, ColorStateList.valueOf(ink));
        }

        if (id == R.id.iv_course_image && !(root instanceof CardView)) {
            view.setOutlineProvider(new ViewOutlineProvider() {
                @Override
                public void getOutline(View v, Outline outline) {
                    outline.setRoundRect(0, 0, v.getWidth(), v.getHeight(), dp(v, 18));
                }
            });
            view.setClipToOutline(true);
        }

        if (view instanceof ViewGroup
                && !(view instanceof com.zen.overlapimagelistview.OverlapImageListView)) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                styleChildren(root, group.getChildAt(i), color);
            }
        }
    }

    private static GradientDrawable shape(View view, int color, int radius) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setShape(GradientDrawable.RECTANGLE);
        drawable.setColor(color);
        drawable.setCornerRadius(dp(view, radius));
        return drawable;
    }

    private static void setBackground(View view, Drawable drawable) {
        int start = view.getPaddingStart();
        int top = view.getPaddingTop();
        int end = view.getPaddingEnd();
        int bottom = view.getPaddingBottom();
        view.setBackground(drawable);
        view.setPaddingRelative(start, top, end, bottom);
    }

    private static int dp(View view, int value) {
        return Math.round(value * view.getResources().getDisplayMetrics().density);
    }
}
