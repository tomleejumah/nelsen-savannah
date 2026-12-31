package com.app.nisisiafrica.data.Repository

import android.util.Log
import com.app.nisisiafrica.DataBase.AppDatabase
import com.app.nisisiafrica.data.Model.ChatMessage
import com.app.nisisiafrica.data.Model.ChatMessageEntity
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.launch

class ChatRepository(private val appDatabase: AppDatabase) {
    private val dao = appDatabase.chatMessageDao()
    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())

    fun getMessages(chatroomId: String): Flow<List<ChatMessageEntity>> =
        dao.getMessages(chatroomId)

    @JvmOverloads
    fun sendMessage(
        chatroomId: String,
        message: String,
        receiverId: String?,
        replyTo: ChatMessageEntity? = null,
        onComplete: (Boolean) -> Unit
    ) {
        if (chatroomId == "nelsen_assistant" || chatroomId.startsWith("ai_assistant_")) {
            sendAssistantMessage(chatroomId, message, onComplete)
            return
        }
        writeMessage(chatroomId, message, "text", message, receiverId, replyTo, onComplete)
    }

    fun loadAssistantHistory(chatroomId: String) {
        val user = FirebaseAuth.getInstance().currentUser ?: return
        user.getIdToken(false).addOnSuccessListener { result ->
            val token = result.token ?: return@addOnSuccessListener
            scope.launch {
                try {
                    val history = com.app.nisisiafrica.data.remote.AssistantApi.history(token)
                    history.forEach { item ->
                        dao.insert(
                            ChatMessageEntity(
                                messageId = item.messageId,
                                chatroomId = chatroomId,
                                senderId = if (item.role == "user") user.uid else "ai_assistant",
                                senderName = if (item.role == "user") "You" else "Nelsen assistant",
                                message = item.text,
                                timestamp = item.createdAt,
                                status = "sent",
                            )
                        )
                    }
                } catch (error: Exception) {
                    Log.e("Assistant", "history failed", error)
                }
            }
        }
    }

    private fun sendAssistantMessage(
        chatroomId: String,
        message: String,
        onComplete: (Boolean) -> Unit,
    ) {
        val user = FirebaseAuth.getInstance().currentUser
        if (user == null) {
            onComplete(false)
            return
        }
        val localId = "local_${System.currentTimeMillis()}"
        scope.launch {
            dao.insert(
                ChatMessageEntity(
                    messageId = localId,
                    chatroomId = chatroomId,
                    senderId = user.uid,
                    senderName = "You",
                    message = message,
                    timestamp = System.currentTimeMillis(),
                    status = "sending",
                )
            )
        }
        user.getIdToken(false).addOnSuccessListener { result ->
            val token = result.token
            if (token.isNullOrBlank()) {
                onComplete(false)
                return@addOnSuccessListener
            }
            scope.launch {
                try {
                    val reply = com.app.nisisiafrica.data.remote.AssistantApi.chat(
                        token,
                        message,
                        "chat",
                    )
                    dao.updateStatus(localId, "sent")
                    lastAssistantError = null
                    dao.insert(
                        ChatMessageEntity(
                            messageId = "ai_${System.currentTimeMillis()}",
                            chatroomId = chatroomId,
                            senderId = "ai_assistant",
                            senderName = "Nelsen assistant",
                            message = reply,
                            timestamp = System.currentTimeMillis(),
                            status = "sent",
                        )
                    )
                    onComplete(true)
                } catch (error: Exception) {
                    dao.updateStatus(localId, "failed")
                    lastAssistantError = error.message
                    Log.e("Assistant", "chat failed", error)
                    onComplete(false)
                }
            }
        }.addOnFailureListener { onComplete(false) }
    }

    @JvmOverloads
    fun sendImageMessage(
        chatroomId: String,
        imageUrl: String,
        receiverId: String?,
        replyTo: ChatMessageEntity? = null,
        onComplete: (Boolean) -> Unit
    ) {
        writeMessage(chatroomId, imageUrl, "image", "\uD83D\uDCF7 Photo", receiverId, replyTo, onComplete)
    }

    /**
     * Sends a non-image attachment (document or audio). [type] is "file" or "audio";
     * the URL is stored as the message body and opened on tap.
     */
    @JvmOverloads
    fun sendMediaMessage(
        chatroomId: String,
        url: String,
        type: String,
        receiverId: String?,
        replyTo: ChatMessageEntity? = null,
        onComplete: (Boolean) -> Unit
    ) {
        val preview = when (type) {
            "audio" -> "\uD83C\uDFB5 Audio"
            "video" -> "\uD83C\uDFA5 Video"
            else -> "\uD83D\uDCC4 Document"
        }
        writeMessage(chatroomId, url, type, preview, receiverId, replyTo, onComplete)
    }

    /**
     * Deletes a message as a tombstone: the body is cleared on Firestore and
     * locally, but the document survives so quoted replies pointing at it still
     * render and the other participant sees "This message was deleted" rather
     * than the message silently vanishing.
     */
    fun deleteMessage(
        chatroomId: String,
        message: ChatMessageEntity,
        onComplete: (Boolean) -> Unit
    ) {
        val uid = FirebaseAuth.getInstance().currentUser?.uid
        if (uid == null || message.senderId != uid) return onComplete(false)

        val db = FirebaseFirestore.getInstance()
        val ref = db.collection("chatRooms").document(chatroomId)
            .collection("messages").document(message.messageId)

        // Optimistic local tombstone; reverted if Firestore rejects the write
        // (typically missing `allow update` on messages in security rules).
        scope.launch { dao.markDeleted(message.messageId) }

        val payload = hashMapOf<String, Any>(
            "deleted" to true,
            "message" to "",
            "type" to "text"
        )
        ref.update(payload)
            .addOnSuccessListener {
                refreshRoomPreviewAfterDelete(chatroomId, message.messageId)
                onComplete(true)
            }
            .addOnFailureListener { updateErr ->
                // Fallback: merge-set in case update is blocked but write isn't.
                ref.set(payload, com.google.firebase.firestore.SetOptions.merge())
                    .addOnSuccessListener {
                        refreshRoomPreviewAfterDelete(chatroomId, message.messageId)
                        onComplete(true)
                    }
                    .addOnFailureListener { setErr ->
                        android.util.Log.e(
                            "ChatRepository",
                            "delete failed update=${updateErr.message} set=${setErr.message}"
                        )
                        scope.launch { dao.insert(message) } // restore
                        onComplete(false)
                    }
            }
    }

    /**
     * If the deleted message was the room's most recent one, recompute the
     * preview from the newest surviving (non-deleted) message.
     */
    private fun refreshRoomPreviewAfterDelete(chatroomId: String, deletedId: String) {
        val db = FirebaseFirestore.getInstance()
        db.collection("chatRooms").document(chatroomId)
            .collection("messages")
            .orderBy("timestamp", Query.Direction.DESCENDING)
            .limit(8)
            .get()
            .addOnSuccessListener { snap ->
                val newestAlive = snap.documents.firstOrNull { doc ->
                    doc.getBoolean("deleted") != true
                }
                val preview = when {
                    newestAlive == null -> DELETED_PLACEHOLDER
                    else -> {
                        val type = newestAlive.getString("type") ?: "text"
                        val body = newestAlive.getString("message").orEmpty()
                        when (type) {
                            "image" -> "\uD83D\uDCF7 Photo"
                            "video" -> "\uD83C\uDFA5 Video"
                            "audio" -> "\uD83C\uDFB5 Audio"
                            "file" -> "\uD83D\uDCC4 Document"
                            else -> body.ifBlank { DELETED_PLACEHOLDER }
                        }
                    }
                }
                // Only rewrite the room preview when the deleted msg was (or is) top.
                val top = snap.documents.firstOrNull()
                if (top == null || top.id == deletedId || newestAlive == null) {
                    db.collection("chatRooms").document(chatroomId)
                        .update("lastMessage", preview)
                }
            }
    }

    /** One-or-two-line quote text for [message], avoiding raw URLs for attachments. */
    private fun quoteSnippet(message: ChatMessageEntity): String = when {
        message.deleted -> DELETED_PLACEHOLDER
        message.type == "image" -> "\uD83D\uDCF7 Photo"
        message.type == "video" -> "\uD83C\uDFA5 Video"
        message.type == "audio" -> "\uD83C\uDFB5 Audio"
        message.type == "file" -> "\uD83D\uDCC4 Document"
        else -> message.message.take(SNIPPET_MAX_CHARS)
    }

    /** Resets the current user's unread badge for a room (called when it's opened). */
    fun markRoomRead(chatroomId: String) {
        val uid = FirebaseAuth.getInstance().currentUser?.uid ?: return
        FirebaseFirestore.getInstance()
            .collection("chatRooms").document(chatroomId)
            .update("unreadCount.$uid", 0)
    }

    private fun writeMessage(
        chatroomId: String,
        content: String,
        type: String,
        lastPreview: String,
        receiverId: String?,
        replyTo: ChatMessageEntity?,
        onComplete: (Boolean) -> Unit
    ) {
        val db = FirebaseFirestore.getInstance()
        val user = FirebaseAuth.getInstance().currentUser ?: return onComplete(false)

        val messageId = db.collection("chatRooms").document(chatroomId)
            .collection("messages").document().id

        val replyId = replyTo?.messageId.orEmpty()
        val replySender = replyTo?.senderName.orEmpty()
        val replySnippet = replyTo?.let { quoteSnippet(it) }.orEmpty()

        val entity = ChatMessageEntity(
            messageId = messageId,
            chatroomId = chatroomId,
            senderId = user.uid,
            senderName = user.displayName ?: "User",
            message = content,
            timestamp = System.currentTimeMillis(),
            type = type,
            status = "sending",
            replyToId = replyId,
            replyToSender = replySender,
            replyToSnippet = replySnippet
        )

        scope.launch { dao.insert(entity) }

        val chatMessage = hashMapOf(
            "messageId" to messageId,
            "senderId" to user.uid,
            "senderName" to (user.displayName ?: "User"),
            "message" to content,
            "timestamp" to FieldValue.serverTimestamp(),
            "type" to type,
            "replyToId" to replyId,
            "replyToSender" to replySender,
            "replyToSnippet" to replySnippet,
            "deleted" to false
        )

        db.collection("chatRooms").document(chatroomId)
            .collection("messages").document(messageId)
            .set(chatMessage)
            .addOnSuccessListener {
                scope.launch { dao.updateStatus(messageId, "sent") }
                val roomUpdates = hashMapOf<String, Any>(
                    "lastMessage" to lastPreview,
                    "lastMessageTimestamp" to FieldValue.serverTimestamp(),
                    "lastMessageSenderId" to user.uid
                )
                if (!receiverId.isNullOrEmpty()) {
                    roomUpdates["unreadCount.$receiverId"] = FieldValue.increment(1)
                }
                if (receiverId == null) {
                    db.collection("chatRooms").document(chatroomId).get()
                        .addOnSuccessListener { room ->
                            if (room.getString("type") == "group" || (room.getString("type") == "system" && !room.getString("schoolId").isNullOrBlank())) {
                                val ids = room.get("userIds") as? List<*> ?: emptyList<Any>()
                                ids.filterIsInstance<String>()
                                    .filter { it != user.uid }
                                    .forEach { id ->
                                        roomUpdates["unreadCount.$id"] = FieldValue.increment(1)
                                    }
                            }
                            db.collection("chatRooms").document(chatroomId).update(roomUpdates)
                        }
                } else {
                    db.collection("chatRooms").document(chatroomId).update(roomUpdates)
                }
                onComplete(true)
            }
            .addOnFailureListener {
                scope.launch { dao.updateStatus(messageId, "failed") }
                onComplete(false)
            }
    }

    // Sync Firestore messages → Room on open
    private var listenerRegistration: ListenerRegistration? = null

    fun clearSyncListener() {
        listenerRegistration?.remove()
        listenerRegistration = null
    }

    fun syncMessages(chatroomId: String) {
        listenerRegistration?.remove()

        val messagesRef = FirebaseFirestore.getInstance()
            .collection("chatRooms").document(chatroomId)
            .collection("messages")

        // Announcements contains legacy/system-authored documents from before the
        // DM schema was standardised. Some of those rows have no timestamp and/or
        // messageId. Firestore orderBy("timestamp") silently excludes documents
        // missing that field, which made an existing announcement appear empty.
        val query = if (chatroomId == "announcements") {
            messagesRef.limit(100)
        } else {
            messagesRef.orderBy("timestamp", Query.Direction.ASCENDING).limit(50)
        }

        listenerRegistration = query.addSnapshotListener { snapshot, e ->
            if (e != null) {
                Log.e("ChatRepository", "message sync failed room=$chatroomId", e)
                return@addSnapshotListener
            }
            val docs = snapshot?.documents ?: return@addSnapshotListener

            // A successful Firestore snapshot is authoritative. Remove old local-only
            // sends that were kept when security rules/network rejected the write.
            scope.launch { dao.deleteFailedMessages(chatroomId) }

            val normalized = docs.mapNotNull { doc ->
                val msg = doc.toObject(ChatMessage::class.java) ?: return@mapNotNull null
                val messageId = msg.messageId.ifBlank { doc.id }
                if (messageId.isBlank()) return@mapNotNull null

                val timestampMs = msg.timestamp?.toDate()?.time
                    ?: doc.getTimestamp("createdAt")?.toDate()?.time
                    ?: doc.getLong("timestamp")
                    ?: doc.getLong("createdAt")
                    ?: 0L

                ChatMessageEntity(
                    messageId = messageId,
                    chatroomId = chatroomId,
                    senderId = msg.senderId.ifBlank {
                        doc.getString("senderId") ?: "nelsen"
                    },
                    senderName = msg.senderName.ifBlank {
                        doc.getString("senderName") ?: "Nelsen"
                    },
                    message = msg.message.ifBlank {
                        doc.getString("text") ?: doc.getString("body") ?: ""
                    },
                    timestamp = timestampMs,
                    type = msg.type.ifBlank { "text" },
                    status = "sent",
                    replyToId = msg.replyToId,
                    replyToSender = msg.replyToSender,
                    replyToSnippet = msg.replyToSnippet,
                    deleted = msg.deleted
                )
            }.sortedBy { it.timestamp }

            scope.launch {
                normalized.forEach { dao.insert(it) }
            }
        }
    }

    companion object {
        const val DELETED_PLACEHOLDER = "This message was deleted"
        private const val SNIPPET_MAX_CHARS = 120
        @Volatile private var lastAssistantError: String? = null
        @JvmStatic fun assistantError(): String? = lastAssistantError
    }
}