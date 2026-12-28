package com.app.nisisiafrica.Adapters

import android.util.Log
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import androidx.paging.PagingDataAdapter
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.RecyclerView
import com.app.nisisiafrica.R
import com.app.nisisiafrica.data.Model.Chatroom
import com.app.nisisiafrica.data.remote.FirebaseRemoteDataSource
import com.bumptech.glide.Glide
import com.google.firebase.auth.FirebaseAuth
import de.hdodenhof.circleimageview.CircleImageView
class ChatRoomAdapter(
    private val onChatroomClick: (Chatroom) -> Unit,
    private val onChatroomLongClick: ((Chatroom) -> Unit)? = null
): PagingDataAdapter<Chatroom, ChatRoomAdapter.ViewHolder>(DIFF_CALLBACK) {

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): ViewHolder {
        val view = LayoutInflater.from(parent.context).inflate(R.layout.item_chat_room, parent, false)
        return ViewHolder(view)
    }

    override fun onBindViewHolder(holder: ViewHolder, position: Int) {
        com.app.nisisiafrica.Utils.ColorfulCards.apply(holder.itemView, position, 2)
        getItem(position)?.let { holder.bind(it) }
    }

    inner class ViewHolder(itemView: View) : RecyclerView.ViewHolder(itemView) {
        private val tvAvatar: CircleImageView = itemView.findViewById(R.id.tvAvatar)
        private val tvName: TextView = itemView.findViewById(R.id.tvName)
        private val tvLastMsg: TextView = itemView.findViewById(R.id.tvLastMsg)
        private val tvUnread: TextView = itemView.findViewById(R.id.tvUnread)
        private val tvTime: TextView = itemView.findViewById(R.id.tvTime)

        private fun formatChatTime(date: Date): String {
            val elapsed = (System.currentTimeMillis() - date.time).coerceAtLeast(0L)
            val minutes = elapsed / 60000L
            return when {
                minutes < 1 -> "now"
                minutes < 60 -> minutes.toString() + "m"
                minutes < 1440 -> (minutes / 60).toString() + "h"
                minutes < 10080 -> (minutes / 1440).toString() + "d"
                else -> SimpleDateFormat("MMM d", Locale.getDefault()).format(date)
            }
        }

        fun bind(chatroom: Chatroom) {
            val currentUserId = FirebaseAuth.getInstance().currentUser?.uid ?: return

            tvName.text = chatroom.listTitle(currentUserId)
            tvLastMsg.text = chatroom.lastMessage?.takeIf { it.isNotBlank() } ?: "No messages yet"
            tvTime.text = chatroom.lastMessageTimestamp?.toDate()?.let { formatChatTime(it) }.orEmpty()

            // Unread Count logic
            val unreadCount = chatroom.unreadCount?.get(currentUserId) ?: 0
            tvUnread.apply {
                visibility = if (unreadCount > 0) View.VISIBLE else View.GONE
                text = unreadCount.toString()
            }

            // Load User Avatar
            val otherUserId = if (chatroom.isMultiParty()) null else chatroom.getOtherUserId(currentUserId)
            tvAvatar.setImageResource(R.drawable.ic_person)
            otherUserId?.let { id ->
                FirebaseRemoteDataSource.getMentorData(id, onSuccess = { mentor ->
                    Glide.with(tvAvatar.context)
                        .load(mentor?.mentorImageUrl)
                        .placeholder(R.drawable.ic_person)
                        .into(tvAvatar)
                }, onError = { /* handle error */ })
            }

            itemView.setOnClickListener { onChatroomClick(chatroom) }
            itemView.setOnLongClickListener {
                onChatroomLongClick?.invoke(chatroom)
                onChatroomLongClick != null
            }
        }
    }

    companion object {
        val DIFF_CALLBACK = object : DiffUtil.ItemCallback<Chatroom>() {
            override fun areItemsTheSame(old: Chatroom, new: Chatroom) = old.chatroomId == new.chatroomId
            override fun areContentsTheSame(old: Chatroom, new: Chatroom) = old == new
        }
    }
}
