package com.app.nisisiafrica;

import android.content.Intent;
import android.view.LayoutInflater;
import android.view.View;
import android.widget.GridLayout;
import android.widget.ImageView;
import android.widget.TextView;

/** Registry of home-screen mini apps. Edit URLs here. */
public final class MiniApps {

    public static final class App {
        public final String id, name, url;
        public final int icon;
        /** First-party apps also receive a Firebase ID token. Never enable for third parties. */
        public final boolean firstParty;

        App(String id, String name, int icon, String url, boolean firstParty) {
            this.id = id;
            this.name = name;
            this.icon = icon;
            this.url = url;
            this.firstParty = firstParty;
        }
    }

    // TODO: set the https URL of each app. Empty = "coming soon".
    static final App[] ALL = {
            new App("buffalo", "Buffalo", R.drawable.mini_buffalo, "https://buffalo.nelsen-savannah.co.ke/", false),
            new App("fsate", "FSATE", R.drawable.mini_fsate, "", false),
            new App("pomora", "Pomora", R.drawable.mini_pomora, "", false),
            new App("threads", "Nelsen Threads", R.drawable.mini_threads, "", false),
            new App("morans", "Morans-dx", R.drawable.mini_morans, "https://morans-dx.nelsen-savannah.co.ke/", false),
            new App("foundation", "Foundation", R.drawable.mini_foundation, "", false),
            new App("morabeza", "Morabeza", R.drawable.mini_morabeza, "", false),
            new App("kidons", "Kidons", R.drawable.mini_kidons, "", false),
            new App("nelsaver", "Nelsaver", R.drawable.mini_nelsaver, "", false),
    };

    static App find(String id) {
        for (App a : ALL) if (a.id.equals(id)) return a;
        return null;
    }

    public static void bind(View root) {
        GridLayout grid = root.findViewById(R.id.gridMiniApps);
        LayoutInflater inflater = LayoutInflater.from(grid.getContext());
        grid.removeAllViews();
        for (App app : ALL) {
            View item = inflater.inflate(R.layout.item_mini_app, grid, false);
            ((ImageView) item.findViewById(R.id.ivMiniIcon)).setImageResource(app.icon);
            ((TextView) item.findViewById(R.id.tvMiniName)).setText(app.name);
            com.app.nisisiafrica.Utils.ColorfulCards.apply(item, grid.getChildCount(), 1);
            GridLayout.LayoutParams lp = new GridLayout.LayoutParams(
                    GridLayout.spec(GridLayout.UNDEFINED), GridLayout.spec(GridLayout.UNDEFINED, 1f));
            lp.width = 0;
            int gap = Math.round(4 * grid.getResources().getDisplayMetrics().density);
            lp.setMargins(gap, gap, gap, gap);
            item.setLayoutParams(lp);
            item.setOnClickListener(v -> {
                if (app.url.isEmpty()) {
                    new androidx.appcompat.app.AlertDialog.Builder(v.getContext()).setTitle(app.name).setMessage("Uuhm, coming soon 👀").setPositiveButton("OK", null).show();
                    return;
                }
                v.getContext().startActivity(new Intent(v.getContext(), MiniAppActivity.class)
                        .putExtra(MiniAppActivity.EXTRA_ID, app.id));
            });
            grid.addView(item);
        }
    }
}
