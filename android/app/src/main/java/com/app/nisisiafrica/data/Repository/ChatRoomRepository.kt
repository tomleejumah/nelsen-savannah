package com.app.nisisiafrica.data.Repository

import androidx.paging.PagingData
import com.app.nisisiafrica.data.Model.Chatroom
import com.app.nisisiafrica.data.remote.FirebaseRemoteDataSource
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

const val ASSISTANT_CHAT_ID = "nelsen_assistant"

class ChatRoomRepository() {

    fun getChatRooms(): Flow<PagingData<Chatroom>> {
        // Live snapshot listener, already sorted newest-first. Wrapped as PagingData
        // so the existing PagingDataAdapter keeps working unchanged.
        return FirebaseRemoteDataSource.getChatRoomsFlow().map { PagingData.from(it) }
    }

    fun initAnnouncementChatRoom(){
        FirebaseRemoteDataSource.initSpecialChatRooms()
//        FirebaseRemoteDataSource.initAnnouncementChatRoom()
    }

    fun getPinnedChatRooms(): Flow<List<Chatroom>> =
        FirebaseRemoteDataSource.getPinnedChatRooms().map { rooms ->
            val assistant = Chatroom(
                chatroomId = ASSISTANT_CHAT_ID,
                name = "Nelsen assistant",
                lastMessage = "Ask about courses and school work",
                type = "ai",
            )
            listOf(assistant) + rooms.filter { it.chatroomId != ASSISTANT_CHAT_ID }
        }

    fun deleteChatRoom(chatroomId: String, onComplete: (Boolean) -> Unit) =
        FirebaseRemoteDataSource.deleteChatRoom(chatroomId, onComplete)
}