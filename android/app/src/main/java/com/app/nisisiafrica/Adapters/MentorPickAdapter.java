package com.app.nisisiafrica.Adapters;

import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;

import com.app.nisisiafrica.R;
import com.app.nisisiafrica.data.Model.MentorItem;
import com.bumptech.glide.Glide;

import java.util.ArrayList;
import java.util.List;

import de.hdodenhof.circleimageview.CircleImageView;

/** Picker for starting a DM with a mentor/tutor. */
public class MentorPickAdapter extends RecyclerView.Adapter<MentorPickAdapter.ViewHolder> {

    public interface OnPick {
        void onPick(MentorItem mentor);
    }

    private final List<MentorItem> items = new ArrayList<>();
    private final List<MentorItem> all = new ArrayList<>();
    private final OnPick listener;

    public MentorPickAdapter(OnPick listener) {
        this.listener = listener;
    }

    public void submit(List<MentorItem> list) {
        all.clear();
        if (list != null) all.addAll(list);
        filter("");
    }

    /** Case-insensitive name filter over the full submitted list. */
    public void filter(String query) {
        String q = query == null ? "" : query.trim().toLowerCase(java.util.Locale.getDefault());
        items.clear();
        for (MentorItem m : all) {
            String n = m.getMentorName() == null ? "" : m.getMentorName().toLowerCase(java.util.Locale.getDefault());
            if (q.isEmpty() || n.contains(q)) items.add(m);
        }
        notifyDataSetChanged();
    }

    @NonNull
    @Override
    public ViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        View v = LayoutInflater.from(parent.getContext()).inflate(R.layout.item_chat_room, parent, false);
        return new ViewHolder(v);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        com.app.nisisiafrica.Utils.ColorfulCards.apply(holder.itemView, position, 2);
        MentorItem m = items.get(position);
        holder.name.setText(m.getMentorName() != null && !m.getMentorName().isEmpty()
                ? m.getMentorName() : "Mentor");
        String desc = m.getMentorDescription();
        holder.lastMsg.setText(desc != null && !desc.isEmpty() ? desc : "Mentor");
        holder.unread.setVisibility(View.GONE);
        Glide.with(holder.avatar.getContext())
                .load(m.getMentorImageUrl())
                .placeholder(R.drawable.ic_person)
                .circleCrop()
                .into(holder.avatar);
        holder.itemView.setOnClickListener(v -> {
            if (listener != null) listener.onPick(m);
        });
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    static class ViewHolder extends RecyclerView.ViewHolder {
        CircleImageView avatar;
        TextView name, lastMsg, unread;

        ViewHolder(@NonNull View itemView) {
            super(itemView);
            avatar = itemView.findViewById(R.id.tvAvatar);
            name = itemView.findViewById(R.id.tvName);
            lastMsg = itemView.findViewById(R.id.tvLastMsg);
            unread = itemView.findViewById(R.id.tvUnread);
        }
    }
}
