package com.app.nisisiafrica.data.remote

import com.google.gson.Gson
import com.google.gson.JsonObject
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

object AssistantApi {
    private const val BASE = "https://api.nelsen-savannah.co.ke"
    private val gson = Gson()
    private val jsonType = "application/json; charset=utf-8".toMediaType()
    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .build()

    data class Message(val messageId: String, val role: String, val text: String, val createdAt: Long)

    fun config(token: String): Boolean {
        val root = get("/lms/assistant", token) ?: return false
        val data = root.getAsJsonObject("data") ?: return false
        return data.get("enabled")?.asBoolean == true
    }

    fun history(token: String): List<Message> {
        val root = get("/lms/assistant/history", token) ?: return emptyList()
        val messages = root.getAsJsonObject("data")?.getAsJsonArray("messages") ?: return emptyList()
        return messages.mapNotNull { item ->
            val obj = item.asJsonObject
            Message(
                messageId = obj.get("messageId")?.asString ?: return@mapNotNull null,
                role = obj.get("role")?.asString ?: "assistant",
                text = obj.get("text")?.asString ?: "",
                createdAt = obj.get("createdAt")?.asLong ?: 0L,
            )
        }
    }

    fun chat(token: String, message: String, screen: String, trackId: String? = null): String {
        val body = JsonObject().apply {
            addProperty("message", message)
            addProperty("screen", screen)
            if (!trackId.isNullOrBlank()) addProperty("trackId", trackId)
        }
        val request = Request.Builder()
            .url("$BASE/lms/assistant/chat")
            .header("Authorization", "Bearer $token")
            .post(gson.toJson(body).toRequestBody(jsonType))
            .build()
        client.newCall(request).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            val root = gson.fromJson(raw, JsonObject::class.java)
            if (!response.isSuccessful || root?.get("ok")?.asBoolean != true) {
                throw IllegalStateException(root?.get("error")?.asString ?: "The assistant could not reply")
            }
            return root.getAsJsonObject("data")?.get("reply")?.asString
                ?: throw IllegalStateException("The assistant returned an empty reply")
        }
    }

    private fun get(path: String, token: String): JsonObject? {
        val request = Request.Builder()
            .url("$BASE$path")
            .header("Authorization", "Bearer $token")
            .get()
            .build()
        client.newCall(request).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            if (!response.isSuccessful) return null
            return gson.fromJson(raw, JsonObject::class.java)
        }
    }
}
