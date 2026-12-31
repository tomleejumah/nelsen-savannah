package com.app.nisisiafrica.Fragments.BaseFragments;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.Manifest;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.text.TextUtils;
import android.util.Log;
import android.view.LayoutInflater;
import android.view.Menu;
import android.view.MenuItem;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.InputMethodManager;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.PickVisualMediaRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.view.ActionMode;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;
import androidx.recyclerview.widget.ConcatAdapter;
import androidx.recyclerview.widget.ItemTouchHelper;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;

import com.app.nisisiafrica.Adapters.ChatAdapter;
import com.app.nisisiafrica.Adapters.ChatRoomAdapter;
import com.app.nisisiafrica.Adapters.ChatSearchAdapter;
import com.app.nisisiafrica.Adapters.MentorPickAdapter;
import com.app.nisisiafrica.Adapters.PinnedChatAdapter;
import com.app.nisisiafrica.Constants;
import com.app.nisisiafrica.DataBase.AppDatabase;
import com.app.nisisiafrica.Interfaces.NotificationApiService;
import com.app.nisisiafrica.Interfaces.SwipeToReplyCallback;
import com.app.nisisiafrica.ProfileActivity;
import com.app.nisisiafrica.MainActivity;
import com.app.nisisiafrica.R;
import com.app.nisisiafrica.Utils.Roles;
import com.app.nisisiafrica.Utils.Util;
import com.app.nisisiafrica.ViewModel.ChatRoomViewModel;
import com.app.nisisiafrica.ViewModel.ChatRoomViewModelFactory;
import com.app.nisisiafrica.ViewModel.ChatViewModel;
import com.app.nisisiafrica.data.Model.ChatMessageEntity;
import com.app.nisisiafrica.data.Model.ChatNotificationRequest;
import com.app.nisisiafrica.data.Model.Chatroom;
import com.app.nisisiafrica.data.Model.NotificationResponse;
import com.app.nisisiafrica.data.Model.UserData;
import com.app.nisisiafrica.data.Model.LmsModels;
import com.app.nisisiafrica.data.Model.MentorItem;
import com.app.nisisiafrica.data.Repository.ChatRepository;
import com.app.nisisiafrica.data.Repository.ChatRoomRepository;
import com.app.nisisiafrica.data.remote.ApiClient;
import com.app.nisisiafrica.data.remote.FirebaseRemoteDataSource;
import com.app.nisisiafrica.data.remote.StorageUploader;
import com.app.nisisiafrica.databinding.FragmentChatBinding;
import com.bumptech.glide.Glide;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

import kotlin.Unit;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

public class ChatFragment extends Fragment {
    private ChatViewModel viewModel;
    private ChatAdapter adapter;
    private String chatroomId;
    private ChatRepository chatRepository;

    private FragmentChatBinding binding;
    private ChatRoomViewModel chatRoomViewModel;
    private UserData userData;
    private String joinedAT, role;
    private boolean isChatOpen, isMentor;
    private String selectedOtherUserId;
    private boolean selectedIsMentor = false;
    private OnBackPressedCallback backCallback;
    private ConcatAdapter concatAdapter;
    private ChatSearchAdapter searchAdapter;
    private final java.util.List<Chatroom> loadedRooms = new ArrayList<>();
    private java.util.List<Chatroom> pinnedRooms = new ArrayList<>();
    private ChatRoomAdapter pagedAdapter;
    private String currentChatId;
    private String currentReceiverId;
    private String activeChatFilter = "all";
    private ActivityResultLauncher<PickVisualMediaRequest> galleryPicker;
    private ActivityResultLauncher<Uri> cameraLauncher;
    private ActivityResultLauncher<String> cameraPermission;
    private Uri pendingCameraUri;
    private ActivityResultLauncher<PickVisualMediaRequest> videoPicker;
    private ActivityResultLauncher<String> documentPicker;
    private String pendingMediaType = "file";
    private static final int MAX_GALLERY_ITEMS = 10;
    private ActionMode messageActionMode;

    @Override
    public void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Must register before the fragment is created — not in onCreateView.
        galleryPicker = registerForActivityResult(
                new ActivityResultContracts.PickMultipleVisualMedia(MAX_GALLERY_ITEMS), uris -> {
                    if (uris == null || uris.isEmpty()) return;
                    if (uris.size() > 1) {
                        Toast.makeText(requireContext(), "Sending " + uris.size() + " items",
                                Toast.LENGTH_SHORT).show();
                    }
                    for (Uri u : uris) {
                        String mime = requireContext().getContentResolver().getType(u);
                        if (mime != null && mime.startsWith("video/")) sendPickedMedia(u, "video");
                        else sendPickedImage(u);
                    }
                });
        cameraLauncher = registerForActivityResult(
                new ActivityResultContracts.TakePicture(), saved -> {
                    Uri photo = pendingCameraUri;
                    pendingCameraUri = null;
                    if (Boolean.TRUE.equals(saved) && photo != null) sendPickedImage(photo);
                });
        cameraPermission = registerForActivityResult(
                new ActivityResultContracts.RequestPermission(), granted -> {
                    if (Boolean.TRUE.equals(granted)) launchCamera();
                    else Toast.makeText(requireContext(), "Camera permission needed",
                            Toast.LENGTH_SHORT).show();
                });
        videoPicker = registerForActivityResult(
                new ActivityResultContracts.PickVisualMedia(), uri -> {
                    if (uri != null) sendPickedMedia(uri, "video");
                });
        documentPicker = registerForActivityResult(
                new ActivityResultContracts.GetContent(), uri -> {
                    if (uri != null) sendPickedMedia(uri, pendingMediaType);
                });
    }

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        binding = FragmentChatBinding.inflate(inflater, container, false);

        initConfiguration();
        setupRecyclerView();
        setupChatListControls();
        setupGlobalClickListeners();
        setupBackNavigation();
        setupChatGlassChrome();

        binding.btnAttach.setOnClickListener(v -> {
            if (currentChatId == null) {
                Toast.makeText(requireContext(), "Open a chat first", Toast.LENGTH_SHORT).show();
                return;
            }
            showAttachmentChooser();
        });

        // Start-chat is now triggered from MainActivity's contextual bottom-bar FAB.
        binding.fabNewChat.setVisibility(View.GONE);

        // Initialize user metadata and global rooms
        handleUserMetadata();
        chatRoomViewModel.initPinnedChats();


        return binding.getRoot();
    }

    private void initConfiguration() {
        joinedAT = Util.getState(Constants.USER_CREATED_AT, "");
        role = Util.getState(Constants.USER_ROLE, "Mentee");

        ChatRoomRepository repository = new ChatRoomRepository();
        ChatRoomViewModelFactory factory = new ChatRoomViewModelFactory(repository);
        chatRoomViewModel = new ViewModelProvider(this, factory).get(ChatRoomViewModel.class);
    }

    private void setupRecyclerView() {
        // 1. Adapters (Method references for cleaner lambda)
        PinnedChatAdapter pinnedAdapter = new PinnedChatAdapter(chatroom -> {
            openChat(chatroom);
            return Unit.INSTANCE;
        });
        pagedAdapter = new ChatRoomAdapter(chatroom -> {
            openChat(chatroom);
            return Unit.INSTANCE;
        }, chatroom -> {
            confirmDeleteChat(chatroom);
            return Unit.INSTANCE;
        });

        // 2. ConcatAdapter to pin items to top
        concatAdapter = new ConcatAdapter(pinnedAdapter, pagedAdapter);
        binding.rvChats.setLayoutManager(new LinearLayoutManager(requireContext()));
        binding.rvChats.setAdapter(concatAdapter);

        searchAdapter = new ChatSearchAdapter(this::openChat);

        // 3. Observers
        chatRoomViewModel.getPinnedChatRooms().observe(getViewLifecycleOwner(), rooms -> {
            pinnedAdapter.submitList(rooms);
            pinnedRooms = rooms != null ? rooms : new ArrayList<>();
            rebuildLoadedRooms();
        });

        chatRoomViewModel.getChatRooms().observe(getViewLifecycleOwner(), pagingData -> {
            pagedAdapter.submitData(getViewLifecycleOwner().getLifecycle(), pagingData);
        });

        pagedAdapter.addOnPagesUpdatedListener(() -> {
            rebuildLoadedRooms();
            return Unit.INSTANCE;
        });

        setupChatSearch();
    }

    private void rebuildLoadedRooms() {
        loadedRooms.clear();
        loadedRooms.addAll(pinnedRooms);
        if (pagedAdapter != null) {
            for (Chatroom room : pagedAdapter.snapshot().getItems()) {
                if (room != null) loadedRooms.add(room);
            }
        }
        applyChatListFilter();
    }

    private void setupChatSearch() {
        binding.etSearch.addTextChangedListener(new android.text.TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                applyChatListFilter();
            }
            @Override public void afterTextChanged(android.text.Editable s) {}
        });
    }

    private void setupChatListControls() {
        binding.btnChatSearch.setOnClickListener(v -> toggleChatSearch());
        binding.chatFilterAll.setOnClickListener(v -> setChatFilter("all"));
        binding.chatFilterDirect.setOnClickListener(v -> setChatFilter("direct"));
        binding.chatFilterGroups.setOnClickListener(v -> setChatFilter("group"));
        binding.btnChatMore.setOnClickListener(v -> showChatMenu(binding.btnChatMore));
    }

    /** Shows/hides the conversation search field. Also called from the MainActivity top bar. */
    public void toggleChatSearch() {
        if (binding == null || !isAdded()) return;
        boolean show = binding.etSearch.getVisibility() != View.VISIBLE;
        binding.etSearch.setVisibility(show ? View.VISIBLE : View.GONE);
        android.view.inputmethod.InputMethodManager imm =
                (android.view.inputmethod.InputMethodManager) requireContext()
                        .getSystemService(Context.INPUT_METHOD_SERVICE);
        if (show) {
            binding.etSearch.requestFocus();
            if (imm != null) imm.showSoftInput(binding.etSearch,
                    android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT);
        } else {
            binding.etSearch.setText("");
            if (imm != null) imm.hideSoftInputFromWindow(binding.etSearch.getWindowToken(), 0);
        }
    }

    /** Filter + announcements/course-group menu, anchored to whichever ⋮ the caller owns. */
    public void showChatMenu(View anchor) {
        if (binding == null || !isAdded() || anchor == null) return;
        android.widget.PopupMenu menu = new android.widget.PopupMenu(requireContext(), anchor);
        String[][] filters = {{"all", "All chats"}, {"direct", "Direct"}, {"group", "Community"}};
        for (String[] f : filters) {
            android.view.MenuItem item = menu.getMenu().add(1, android.view.Menu.NONE, android.view.Menu.NONE, f[1]);
            item.setCheckable(true);
            item.setChecked(f[0].equals(activeChatFilter));
            item.setOnMenuItemClickListener(i -> { setChatFilter(f[0]); return true; });
        }
        menu.getMenu().setGroupCheckable(1, true, true);
        menu.getMenu().add("School announcements").setOnMenuItemClickListener(item -> {
            showSchoolAnnouncementsPicker();
            return true;
        });
        menu.getMenu().add("Course group chat").setOnMenuItemClickListener(item -> {
            showCourseGroupPicker();
            return true;
        });
        menu.show();
    }

    private void setChatFilter(String filter) {
        activeChatFilter = filter;
        int selected = R.drawable.bg_chat_filter_selected;
        int unselected = R.drawable.bg_chat_filter_unselected;
        binding.chatFilterAll.setBackgroundResource("all".equals(filter) ? selected : unselected);
        binding.chatFilterDirect.setBackgroundResource("direct".equals(filter) ? selected : unselected);
        binding.chatFilterGroups.setBackgroundResource("group".equals(filter) ? selected : unselected);
        binding.chatFilterAll.setTextColor(ContextCompat.getColor(requireContext(),
                "all".equals(filter) ? R.color.white : R.color.ink_soft));
        binding.chatFilterDirect.setTextColor(ContextCompat.getColor(requireContext(),
                "direct".equals(filter) ? R.color.white : R.color.ink_soft));
        binding.chatFilterGroups.setTextColor(ContextCompat.getColor(requireContext(),
                "group".equals(filter) ? R.color.white : R.color.ink_soft));
        applyChatListFilter();
    }

    private void applyChatListFilter() {
        if (binding == null || concatAdapter == null || searchAdapter == null) return;
        String query = binding.etSearch.getText().toString().trim().toLowerCase(Locale.getDefault());
        if (query.isEmpty() && "all".equals(activeChatFilter)) {
            binding.rvChats.setAdapter(concatAdapter);
            return;
        }
        String currentUserId = FirebaseAuth.getInstance().getUid();
        ArrayList<Chatroom> filtered = new ArrayList<>();
        for (Chatroom room : loadedRooms) {
            if (room == null) continue;
            String type = room.getType() == null ? "direct" : room.getType();
            if ("direct".equals(activeChatFilter) && !"direct".equals(type)) continue;
            if ("group".equals(activeChatFilter) && !"group".equals(type)) continue;
            String name = room.listTitle(currentUserId == null ? "" : currentUserId);
            if (query.isEmpty() || (name != null && name.toLowerCase(Locale.getDefault()).contains(query))) {
                filtered.add(room);
            }
        }
        if (binding.rvChats.getAdapter() != searchAdapter) binding.rvChats.setAdapter(searchAdapter);
        searchAdapter.submit(filtered);
    }

    private void openChat(Chatroom chatroom) {
        if (chatroom == null) return;

        String currentUserId = FirebaseAuth.getInstance().getUid();
        String chatId = chatroom.getChatroomId();
        String type = chatroom.getType() != null ? chatroom.getType() : "direct";

        currentChatId = chatId;
        currentReceiverId = ("group".equals(type) || "system".equals(type) || "ai".equals(type))
                ? null : chatroom.getOtherUserId(currentUserId);

        // Open the assistant in the same full chat screen as every other conversation,
        // so the message box stays visible above the keyboard.
        showChatDetail(false);
        binding.etMessage.setText("");
        clearReply();

        updateChatHeader(chatroom, type, currentUserId);

        boolean schoolAnnouncement = "system".equals(type) && !chatroom.getSchoolId().isEmpty();
        boolean canPublish = !schoolAnnouncement || chatroom.getAdminIds().contains(currentUserId);
        binding.bottomChatBar.setVisibility(canPublish ? View.VISIBLE : View.GONE);
        binding.chatComposerBlur.setVisibility(canPublish ? View.VISIBLE : View.GONE);

        startRealtimeMessages(chatId);
        // startRealtimeMessages creates the message adapter. Configure sender
        // attribution only after that adapter exists.
        adapter.setShowSenderNames(!"direct".equals(type) && !"ai".equals(type));
        setupSendAction(chatId, chatroom);
        viewModel.markRead(chatId);
    }

    /** Confirms then deletes a chat (skips system/AI/announcement rooms). */
    private void confirmDeleteChat(Chatroom chatroom) {
        if (chatroom == null) return;
        String type = chatroom.getType() != null ? chatroom.getType() : "direct";
        if ("system".equals(type) || "ai".equals(type) || "group".equals(type)) {
            Toast.makeText(requireContext(), "This chat can't be deleted", Toast.LENGTH_SHORT).show();
            return;
        }
        String currentUserId = FirebaseAuth.getInstance().getUid();
        String name = chatroom.getOtherUserName(currentUserId);
        new com.google.android.material.dialog.MaterialAlertDialogBuilder(requireContext())
                .setTitle("Delete chat")
                .setMessage("Delete your conversation" + (name != null ? " with " + name : "") + "? This can't be undone.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Delete", (d, w) -> {
                    String chatId = chatroom.getChatroomId();
                    chatRoomViewModel.deleteChatRoom(chatId, ok -> {
                        if (binding == null) return Unit.INSTANCE;
                        Toast.makeText(requireContext(),
                                ok ? "Chat deleted" : "Couldn't delete chat", Toast.LENGTH_SHORT).show();
                        if (ok && chatId.equals(currentChatId)) {
                            showChatList();
                            currentChatId = null;
                        }
                        return Unit.INSTANCE;
                    });
                })
                .show();
    }
    /** Choose a school announcements room from active school memberships. */
    private void showSchoolAnnouncementsPicker() {
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null || !isAdded()) return;
        user.getIdToken(false).addOnSuccessListener(token -> {
            String bearer = "Bearer " + token.getToken();
            ApiClient.getLmsService().mySchoolAnnouncements(bearer)
                    .enqueue(new Callback<com.google.gson.JsonObject>() {
                        @Override public void onResponse(Call<com.google.gson.JsonObject> call,
                                                         Response<com.google.gson.JsonObject> response) {
                            if (!isAdded()) return;
                            if (!response.isSuccessful() || response.body() == null) {
                                Toast.makeText(requireContext(), "Couldn't load school announcements", Toast.LENGTH_SHORT).show();
                                return;
                            }
                            com.google.gson.JsonArray schools = response.body().getAsJsonArray("schools");
                            if (schools == null || schools.size() == 0) {
                                Toast.makeText(requireContext(), "No active school memberships", Toast.LENGTH_SHORT).show();
                                return;
                            }
                            String[] names = new String[schools.size()];
                            for (int i = 0; i < schools.size(); i++) {
                                names[i] = schools.get(i).getAsJsonObject().get("name").getAsString();
                            }
                            new com.google.android.material.dialog.MaterialAlertDialogBuilder(requireContext())
                                    .setTitle("School announcements")
                                    .setItems(names, (dialog, index) -> {
                                        com.google.gson.JsonObject school = schools.get(index).getAsJsonObject();
                                        String id = school.get("chatroomId").getAsString();
                                        com.google.firebase.firestore.FirebaseFirestore.getInstance()
                                                .collection("chatRooms").document(id).get()
                                                .addOnSuccessListener(doc -> {
                                                    if (!isAdded()) return;
                                                    if (!doc.exists()) {
                                                        String schoolId = school.get("schoolId").getAsString();
                                                        ApiClient.getLmsService().openSchoolAnnouncements(
                                                                bearer, schoolId, new com.google.gson.JsonObject())
                                                                .enqueue(new Callback<com.google.gson.JsonObject>() {
                                                                    @Override public void onResponse(Call<com.google.gson.JsonObject> call,
                                                                                                     Response<com.google.gson.JsonObject> response) {
                                                                        if (!isAdded()) return;
                                                                        if (!response.isSuccessful()) {
                                                                            Toast.makeText(requireContext(), "Only school admins can set up announcements", Toast.LENGTH_LONG).show();
                                                                            return;
                                                                        }
                                                                        com.google.firebase.firestore.FirebaseFirestore.getInstance()
                                                                                .collection("chatRooms").document(id).get()
                                                                                .addOnSuccessListener(created -> {
                                                                                    if (!isAdded()) return;
                                                                                    Chatroom room = created.toObject(Chatroom.class);
                                                                                    if (room != null) openChat(room);
                                                                                });
                                                                    }
                                                                    @Override public void onFailure(Call<com.google.gson.JsonObject> call, Throwable t) {
                                                                        if (isAdded()) Toast.makeText(requireContext(), "Couldn't set up announcements", Toast.LENGTH_SHORT).show();
                                                                    }
                                                                });
                                                        return;
                                                    }
                                                    Chatroom room = doc.toObject(Chatroom.class);
                                                    if (room != null) openChat(room);
                                                })
                                                .addOnFailureListener(e -> {
                                                    if (isAdded()) Toast.makeText(requireContext(), "Couldn't open announcements", Toast.LENGTH_SHORT).show();
                                                });
                                    }).show();
                        }
                        @Override public void onFailure(Call<com.google.gson.JsonObject> call, Throwable t) {
                            if (isAdded()) Toast.makeText(requireContext(), "Couldn't load announcements", Toast.LENGTH_SHORT).show();
                        }
                    });
        });
    }

    /** Mentor course group chats are distinct from Communities. */
    private void showCourseGroupPicker() {
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null || !isAdded()) return;
        user.getIdToken(false).addOnSuccessListener(token -> {
            String bearer = "Bearer " + token.getToken();
            ApiClient.getLmsService().mentorChatCourses(bearer).enqueue(new Callback<com.google.gson.JsonObject>() {
                @Override public void onResponse(Call<com.google.gson.JsonObject> call, Response<com.google.gson.JsonObject> response) {
                    if (!isAdded() || response.body() == null || !response.isSuccessful()) return;
                    com.google.gson.JsonArray courses = response.body().getAsJsonArray("courses");
                    if (courses == null || courses.size() == 0) {
                        Toast.makeText(requireContext(), "No assigned courses", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    String[] labels = new String[courses.size()];
                    for (int i = 0; i < courses.size(); i++) labels[i] = courses.get(i).getAsJsonObject().get("title").getAsString();
                    new com.google.android.material.dialog.MaterialAlertDialogBuilder(requireContext())
                            .setTitle("Choose course for group chat")
                            .setItems(labels, (d, which) -> {
                                String id = courses.get(which).getAsJsonObject().get("trackId").getAsString();
                                showCourseChatMembers(bearer, id, labels[which]);
                            }).show();
                }
                @Override public void onFailure(Call<com.google.gson.JsonObject> call, Throwable t) {
                    if (isAdded()) Toast.makeText(requireContext(), "Couldn't load courses", Toast.LENGTH_SHORT).show();
                }
            });
        });
    }

    private void showCourseChatMembers(String bearer, String trackId, String courseTitle) {
        new com.google.android.material.dialog.MaterialAlertDialogBuilder(requireContext())
                .setTitle(courseTitle)
                .setMessage("Create or open this course's group chat? All assigned mentors and enrolled mentees are added automatically. Only one chat exists per course.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Open group chat", (dialog, which) -> {
                    ApiClient.getLmsService().createCourseGroupChat(
                            bearer, trackId, new com.google.gson.JsonObject())
                            .enqueue(new Callback<com.google.gson.JsonObject>() {
                                @Override public void onResponse(Call<com.google.gson.JsonObject> call,
                                                                  Response<com.google.gson.JsonObject> response) {
                                    if (!isAdded()) return;
                                    if (!response.isSuccessful() || response.body() == null) {
                                        Toast.makeText(requireContext(), "Couldn't open course chat", Toast.LENGTH_SHORT).show();
                                        return;
                                    }
                                    com.google.gson.JsonObject data = response.body();
                                    String id = data.get("chatroomId").getAsString();
                                    String name = data.get("name").getAsString();
                                    if (pagedAdapter != null) pagedAdapter.refresh();
                                    com.google.firebase.firestore.FirebaseFirestore.getInstance()
                                            .collection("chatRooms").document(id).get()
                                            .addOnSuccessListener(snapshot -> {
                                                if (!isAdded() || !snapshot.exists()) return;
                                                Chatroom room = snapshot.toObject(Chatroom.class);
                                                if (room != null) openChat(room);
                                            });
                                }
                                @Override public void onFailure(Call<com.google.gson.JsonObject> call, Throwable t) {
                                    if (isAdded()) Toast.makeText(requireContext(), "Couldn't open course chat", Toast.LENGTH_SHORT).show();
                                }
                            });
                }).show();
    }

    /** Bottom-sheet: any school member can message another active member of the same school. */
    public void showNewChatPicker() {
        String me = FirebaseAuth.getInstance().getUid();
        if (me == null) {
            Toast.makeText(requireContext(), "Not signed in", Toast.LENGTH_SHORT).show();
            return;
        }

        com.google.android.material.bottomsheet.BottomSheetDialog dialog =
                new com.google.android.material.bottomsheet.BottomSheetDialog(requireContext());
        LinearLayout sheet = new LinearLayout(requireContext());
        sheet.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(16);
        sheet.setPadding(pad, pad, pad, pad);

        TextView title = new TextView(requireContext());
        title.setText(R.string.chat_pick_mentor_title);
        title.setTextSize(18f);
        title.setTypeface(title.getTypeface(), android.graphics.Typeface.BOLD);
        title.setPadding(0, 0, 0, dp(12));
        sheet.addView(title);

        android.widget.EditText pickerSearch = new android.widget.EditText(requireContext());
        pickerSearch.setHint("Search");
        pickerSearch.setSingleLine(true);
        pickerSearch.setVisibility(View.GONE);
        sheet.addView(pickerSearch);

        TextView status = new TextView(requireContext());
        status.setText("Loading…");
        status.setTextColor(ContextCompat.getColor(requireContext(), R.color.muted));
        sheet.addView(status);

        RecyclerView rv = new RecyclerView(requireContext());
        rv.setLayoutManager(new LinearLayoutManager(requireContext()));
        rv.setVisibility(View.GONE);
        MentorPickAdapter adapter = new MentorPickAdapter(mentor -> {
            dialog.dismiss();
            startMentorDirectChat(mentor);
        });
        pickerSearch.addTextChangedListener(new android.text.TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                adapter.filter(s == null ? "" : s.toString());
            }
            @Override public void afterTextChanged(android.text.Editable s) {}
        });
        rv.setAdapter(adapter);
        sheet.addView(rv, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView announcementOption = new TextView(requireContext());
        announcementOption.setText("School announcements");
        announcementOption.setTextSize(16f);
        announcementOption.setPadding(0, dp(12), 0, dp(12));
        announcementOption.setOnClickListener(v -> { dialog.dismiss(); showSchoolAnnouncementsPicker(); });
        sheet.addView(announcementOption, 1);

        if (Roles.isMentorTitle()) {
            TextView groupOption = new TextView(requireContext());
            groupOption.setText("Create course group chat");
            groupOption.setTextSize(16f);
            groupOption.setPadding(0, dp(12), 0, dp(12));
            groupOption.setOnClickListener(v -> { dialog.dismiss(); showCourseGroupPicker(); });
            sheet.addView(groupOption, 1);
        }
        dialog.setContentView(sheet);
        dialog.show();

        loadSchoolDirectory(me, status, rv, adapter, pickerSearch);
    }

    private void loadSchoolDirectory(String me, TextView status, RecyclerView rv,
                                     MentorPickAdapter adapter, View pickerSearch) {
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user == null) {
            status.setText(R.string.chat_no_school_members);
            return;
        }
        user.getIdToken(false).addOnSuccessListener(result -> {
            String bearer = "Bearer " + result.getToken();
            ApiClient.getLmsService().schoolDirectory(bearer, 200).enqueue(new retrofit2.Callback<>() {
                @Override
                public void onResponse(retrofit2.Call<LmsModels.SchoolDirectoryEnvelope> call,
                                       retrofit2.Response<LmsModels.SchoolDirectoryEnvelope> response) {
                    if (binding == null || !isAdded()) return;
                    LmsModels.SchoolDirectoryEnvelope body = response.body();
                    java.util.List<com.app.nisisiafrica.data.Model.MentorItem> people = new ArrayList<>();
                    if (response.isSuccessful() && body != null && body.ok
                            && body.data != null && body.data.members != null) {
                        for (LmsModels.SchoolDirectoryMember member : body.data.members) {
                            if (member == null || TextUtils.isEmpty(member.uid) || me.equals(member.uid)) continue;
                            String role = member.role != null ? member.role : "Member";
                            people.add(new com.app.nisisiafrica.data.Model.MentorItem(
                                    member.uid,
                                    member.avatarUrl != null ? member.avatarUrl : "",
                                    member.name != null ? member.name : "Member",
                                    role,
                                    "",
                                    new ArrayList<>(),
                                    new java.util.HashSet<>(),
                                    null,
                                    null,
                                    null
                            ));
                        }
                    }
                    if (people.isEmpty()) {
                        status.setText(R.string.chat_no_school_members);
                        return;
                    }
                    status.setVisibility(View.GONE);
                    rv.setVisibility(View.VISIBLE);
                    pickerSearch.setVisibility(View.VISIBLE);
                    adapter.submit(people);
                }

                @Override
                public void onFailure(retrofit2.Call<LmsModels.SchoolDirectoryEnvelope> call, Throwable t) {
                    if (binding == null || !isAdded()) return;
                    status.setText(R.string.chat_no_school_members);
                }
            });
        }).addOnFailureListener(e -> {
            if (binding == null || !isAdded()) return;
            status.setText(R.string.chat_no_school_members);
        });
    }

    /** Open the global announcements room from a verified app link/share. */
    public void openAnnouncementChat() {
        String me = FirebaseAuth.getInstance().getUid();
        if (me == null) return;
        java.util.Map<String, String> names = new java.util.HashMap<>();
        names.put(me, resolveMyDisplayName());
        Chatroom room = new Chatroom(
                "announcements",
                java.util.Collections.singletonList(me),
                names,
                "Announcements",
                null,
                "",
                java.util.Collections.emptyMap(),
                "system"
        );
        openChat(room);
    }

    /** Resolve notification targets against Firestore membership before opening. */
    public void openNotificationChat(String chatId) {
        String uid = FirebaseAuth.getInstance().getUid();
        if (uid == null || TextUtils.isEmpty(chatId)) return;
        com.google.firebase.firestore.FirebaseFirestore.getInstance()
                .collection("chatRooms").document(chatId).get()
                .addOnSuccessListener(doc -> {
                    if (!isAdded() || binding == null || !doc.exists()) return;
                    Chatroom room = doc.toObject(Chatroom.class);
                    if (room == null || !room.getUserIds().contains(uid)) {
                        Toast.makeText(requireContext(), "Chat no longer available", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    openChat(room);
                })
                .addOnFailureListener(error -> {
                    if (isAdded()) Toast.makeText(requireContext(), "Couldn't open chat", Toast.LENGTH_SHORT).show();
                });
    }

    /** Open the assistant as a normal full-screen chat. */
    public void openAssistantChat() {
        String me = FirebaseAuth.getInstance().getUid();
        if (me == null) return;
        java.util.Map<String, String> names = new java.util.HashMap<>();
        names.put(me, resolveMyDisplayName());
        Chatroom room = new Chatroom(
                "nelsen_assistant",
                java.util.Collections.singletonList(me),
                names,
                "Ask about courses and school work",
                null,
                "",
                java.util.Collections.emptyMap(),
                "ai"
        );
        openChat(room);
    }

    /** Open an existing direct chat from Profile → Message. */
    public void openDirectChat(String chatId, String otherId, String otherName) {
        if (TextUtils.isEmpty(chatId)) return;
        String me = FirebaseAuth.getInstance().getUid();
        if (me == null) return;
        String myName = resolveMyDisplayName();
        String name = !TextUtils.isEmpty(otherName) ? otherName : "Mentor";
        java.util.Map<String, String> names = new java.util.HashMap<>();
        names.put(me, myName);
        if (!TextUtils.isEmpty(otherId)) names.put(otherId, name);
        Chatroom room = new Chatroom(
                chatId,
                otherId != null ? java.util.Arrays.asList(me, otherId) : java.util.Collections.singletonList(me),
                names,
                "No Messages Yet",
                null,
                "",
                java.util.Collections.emptyMap(),
                "direct"
        );
        openChat(room);
    }

    private void startMentorDirectChat(com.app.nisisiafrica.data.Model.MentorItem mentor) {
        if (mentor == null || mentor.getMentorId() == null) return;
        String me = FirebaseAuth.getInstance().getUid();
        if (me == null) return;
        String otherName = mentor.getMentorName() != null && !mentor.getMentorName().isEmpty()
                ? mentor.getMentorName() : "Member";
        String myName = resolveMyDisplayName();

        Toast.makeText(requireContext(), R.string.chat_starting, Toast.LENGTH_SHORT).show();
        FirebaseRemoteDataSource.INSTANCE.createOrGetDirectChatRoom(
                mentor.getMentorId(), otherName, myName, chatId -> {
                    if (binding == null || !isAdded()) return Unit.INSTANCE;
                    if (chatId == null) {
                        Toast.makeText(requireContext(), "Couldn't start chat", Toast.LENGTH_SHORT).show();
                        return Unit.INSTANCE;
                    }
                    java.util.Map<String, String> names = new java.util.HashMap<>();
                    names.put(me, myName);
                    names.put(mentor.getMentorId(), otherName);
                    Chatroom room = new Chatroom(
                            chatId,
                            java.util.Arrays.asList(me, mentor.getMentorId()),
                            names,
                            "No Messages Yet",
                            null,
                            "",
                            java.util.Collections.emptyMap(),
                            "direct"
                    );
                    if (pagedAdapter != null) pagedAdapter.refresh();
                    openChat(room);
                    return Unit.INSTANCE;
                });
    }

    private String resolveMyDisplayName() {
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user != null && user.getDisplayName() != null && !user.getDisplayName().trim().isEmpty()) {
            return user.getDisplayName().trim();
        }
        if (user != null && user.getEmail() != null) {
            String email = user.getEmail();
            int at = email.indexOf('@');
            return at > 0 ? email.substring(0, at) : email;
        }
        return "Mentor";
    }

    /** Bottom sheet icon grid: Gallery (multi), Camera, Video, Audio, Document. */
    private void showAttachmentChooser() {
        if (!isAdded()) return;
        final com.google.android.material.bottomsheet.BottomSheetDialog sheet =
                new com.google.android.material.bottomsheet.BottomSheetDialog(requireContext());
        View root = getLayoutInflater().inflate(R.layout.sheet_chat_attachments, null);
        root.findViewById(R.id.attach_gallery).setOnClickListener(v -> {
            sheet.dismiss();
            galleryPicker.launch(new PickVisualMediaRequest.Builder()
                    .setMediaType(ActivityResultContracts.PickVisualMedia.ImageAndVideo.INSTANCE)
                    .build());
        });
        root.findViewById(R.id.attach_camera).setOnClickListener(v -> {
            sheet.dismiss();
            launchCamera();
        });
        root.findViewById(R.id.attach_video).setOnClickListener(v -> {
            sheet.dismiss();
            videoPicker.launch(new PickVisualMediaRequest.Builder()
                    .setMediaType(ActivityResultContracts.PickVisualMedia.VideoOnly.INSTANCE)
                    .build());
        });
        root.findViewById(R.id.attach_audio).setOnClickListener(v -> {
            sheet.dismiss();
            pendingMediaType = "audio";
            documentPicker.launch("audio/*");
        });
        root.findViewById(R.id.attach_document).setOnClickListener(v -> {
            sheet.dismiss();
            pendingMediaType = "file";
            documentPicker.launch("*/*");
        });
        sheet.setContentView(root);
        sheet.show();
    }

    /** CAMERA is declared in the manifest, so ACTION_IMAGE_CAPTURE needs the runtime grant first. */
    private void launchCamera() {
        if (!isAdded()) return;
        if (ContextCompat.checkSelfPermission(requireContext(), Manifest.permission.CAMERA)
                != PackageManager.PERMISSION_GRANTED) {
            cameraPermission.launch(Manifest.permission.CAMERA);
            return;
        }
        try {
            java.io.File dir = new java.io.File(requireContext().getCacheDir(), "chat_camera");
            if (!dir.exists() && !dir.mkdirs()) throw new java.io.IOException("mkdirs failed");
            java.io.File file = new java.io.File(dir, "IMG_" + System.currentTimeMillis() + ".jpg");
            pendingCameraUri = FileProvider.getUriForFile(requireContext(),
                    requireContext().getPackageName() + ".provider", file);
            cameraLauncher.launch(pendingCameraUri);
        } catch (Exception e) {
            pendingCameraUri = null;
            android.util.Log.w("ChatAttach", "Camera launch failed", e);
            Toast.makeText(requireContext(), "Can't open camera", Toast.LENGTH_SHORT).show();
        }
    }

    private void sendPickedMedia(Uri uri, String type) {
        if (currentChatId == null) return;
        Toast.makeText(requireContext(), "Uploading...", Toast.LENGTH_SHORT).show();
        final String chatId = currentChatId;
        final String receiverId = currentReceiverId;
        final ChatMessageEntity replyTarget = replyingTo;
        clearReply();
        String folder = "audio".equals(type) ? "chat_audio"
                : "video".equals(type) ? "chat_video"
                : "chat_files";
        StorageUploader.upload(uri, folder, (success, url) -> {
            if (binding == null || viewModel == null) return;
            if (success && url != null) {
                viewModel.sendMediaMessage(chatId, url, type, receiverId, replyTarget, ok -> {
                    if (!ok) Toast.makeText(requireContext(), "Not sent", Toast.LENGTH_SHORT).show();
                    return Unit.INSTANCE;
                });
            } else {
                Toast.makeText(requireContext(), "Upload failed", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void sendPickedImage(Uri uri) {
        if (currentChatId == null) return;
        Toast.makeText(requireContext(), "Uploading image...", Toast.LENGTH_SHORT).show();
        final String chatId = currentChatId;
        final String receiverId = currentReceiverId;
        final ChatMessageEntity replyTarget = replyingTo;
        clearReply();
        StorageUploader.upload(uri, "chat_images", (success, url) -> {
            if (binding == null || viewModel == null) return;
            if (success && url != null) {
                viewModel.sendImageMessage(chatId, url, receiverId, replyTarget, ok -> {
                    if (!ok) Toast.makeText(requireContext(), "Image not sent", Toast.LENGTH_SHORT).show();
                    return Unit.INSTANCE;
                });
            } else {
                Toast.makeText(requireContext(), "Upload failed", Toast.LENGTH_SHORT).show();
            }
        });
    }

    /** Lists everyone in a group chat; mentors (room admins) are tagged and listed first. */
    private void showGroupMembers(Chatroom chatroom) {
        if (chatroom == null || !isAdded()) return;
        java.util.List<String> admins = chatroom.getAdminIds();
        java.util.List<String> ids = new ArrayList<>(chatroom.getUserIds());
        java.util.Collections.sort(ids, (a, b) -> {
            boolean aa = admins.contains(a);
            boolean bb = admins.contains(b);
            if (aa != bb) return aa ? -1 : 1;
            String an = chatroom.getUserNames().get(a);
            String bn = chatroom.getUserNames().get(b);
            return (an == null ? "" : an).compareToIgnoreCase(bn == null ? "" : bn);
        });
        String[] labels = new String[ids.size()];
        for (int i = 0; i < ids.size(); i++) {
            String name = chatroom.getUserNames().get(ids.get(i));
            if (name == null || name.isEmpty()) name = "Member";
            labels[i] = admins.contains(ids.get(i)) ? name + "  ·  Mentor" : name;
        }
        new com.google.android.material.dialog.MaterialAlertDialogBuilder(requireContext())
                .setTitle(ids.size() + " participants")
                .setItems(labels, null)
                .setPositiveButton("Close", null)
                .show();
    }

    private void updateChatHeader(Chatroom chatroom, String type, String currentUserId) {
        binding.btnViewProfile.setVisibility(View.GONE);
        binding.tvChatRole.setOnClickListener(null);
        binding.tvChatRole.setClickable(false);

        switch (type) {
            case "system":
                binding.tvChatName.setText(chatroom.getName().isEmpty() ? getString(R.string.chat_announcements) : chatroom.getName());
                binding.tvChatRole.setText(R.string.chat_official_updates);
                Glide.with(this).load(R.drawable.nelsen_icon).circleCrop().into(binding.tvHeaderAvatar);
                userData = null;
                selectedOtherUserId = null;
                break;
            case "group":
                binding.tvChatName.setText(chatroom.getName().isEmpty() ? "Course group" : chatroom.getName());
                binding.tvChatRole.setText(chatroom.getUserIds().size() + " participants");
                binding.tvChatRole.setOnClickListener(v -> showGroupMembers(chatroom));
                Glide.with(this).load(R.drawable.ic_person).circleCrop().into(binding.tvHeaderAvatar);
                userData = null;
                selectedOtherUserId = null;
                selectedIsMentor = false;
                break;
            case "ai":
                binding.tvChatName.setText(R.string.chat_ai_assistant);
                binding.tvChatRole.setText(R.string.chat_virtual_help);
                Glide.with(this).load(R.drawable.ic_ai_assistant).circleCrop().into(binding.tvHeaderAvatar);
                userData = null;
                selectedOtherUserId = null;
                break;
            default: // Direct Chat
                binding.btnViewProfile.setVisibility(View.VISIBLE);
                String otherUserId = chatroom.getOtherUserId(currentUserId);
                String otherName = chatroom.getOtherUserName(currentUserId);
                binding.tvChatName.setText(otherName);
                binding.tvChatRole.setText("");
                Glide.with(this).load(R.drawable.ic_person).circleCrop().into(binding.tvHeaderAvatar);

                // Reset immediately so the header never shows the previously opened
                // person while the new one is still loading.
                userData = null;
                selectedOtherUserId = otherUserId;

                if (otherUserId != null) {
                    selectedIsMentor = false;
                    FirebaseRemoteDataSource.INSTANCE.getRemoteUserData(otherUserId, user -> {
                        // Ignore late callbacks from a previously opened chat.
                        if (!otherUserId.equals(selectedOtherUserId)) return Unit.INSTANCE;
                        boolean hasName = user != null
                                && (((user.getFirstName() != null && !user.getFirstName().isEmpty()))
                                || (user.getEmail() != null && !user.getEmail().isEmpty()));
                        if (user != null && hasName) {
                            userData = user;
                            Glide.with(this).load(user.getPhotoUrl()).circleCrop()
                                    .placeholder(R.drawable.ic_person).into(binding.tvHeaderAvatar);
                            binding.tvChatRole.setText(user.getUserRole());
                            selectedIsMentor = Roles.actsAsMentor(user.getUserRole());
                        } else {
                            // The partner is likely a mentor (stored under /mentors, not /users).
                            loadMentorProfileFallback(otherUserId, otherName);
                        }
                        return Unit.INSTANCE;
                    }, e -> {
                        loadMentorProfileFallback(otherUserId, otherName);
                        return Unit.INSTANCE;
                    });

                }
                break;
        }
    }

    /** Fills the header from the /mentors node when the partner has no /users record. */
    private void loadMentorProfileFallback(String mentorId, String fallbackName) {
        FirebaseRemoteDataSource.INSTANCE.getMentorData(mentorId, mentor -> {
            if (binding == null || !mentorId.equals(selectedOtherUserId)) return Unit.INSTANCE;
            if (mentor == null) return Unit.INSTANCE;
            selectedIsMentor = true;
            String name = mentor.getMentorName() != null && !mentor.getMentorName().isEmpty()
                    ? mentor.getMentorName() : fallbackName;
            binding.tvChatName.setText(name != null ? name : "");
            binding.tvChatRole.setText(R.string.chat_role_mentor);
            Glide.with(this).load(mentor.getMentorImageUrl())
                    .placeholder(R.drawable.ic_person).circleCrop().into(binding.tvHeaderAvatar);
            return Unit.INSTANCE;
        }, e -> Unit.INSTANCE);
    }

    private void startRealtimeMessages(String chatId) {

        if (chatRepository != null) {
            chatRepository.clearSyncListener();
        }

        AppDatabase db = AppDatabase.getInstance(requireContext());
        chatRepository = new ChatRepository(db);
        viewModel = new ViewModelProvider(this, new ChatViewModel.Factory(chatRepository))
                .get(ChatViewModel.class);
        adapter = new ChatAdapter();


        // swipe to reply
        // in startRealtimeMessages, after setting adapter
        binding.rvMessages.addOnItemTouchListener(new RecyclerView.OnItemTouchListener() {
            private float startX, startY;

            @Override
            public boolean onInterceptTouchEvent(@NonNull RecyclerView rv, @NonNull MotionEvent e) {
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = e.getX();
                        startY = e.getY();
                        break;
                    case MotionEvent.ACTION_MOVE:
                        float dx = Math.abs(e.getX() - startX);
                        float dy = Math.abs(e.getY() - startY);
                        if (dx > dy && dx > 10) {
                            // horizontal swipe — block panels from stealing it
                            rv.getParent().requestDisallowInterceptTouchEvent(true);
                        }
                        break;
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        rv.getParent().requestDisallowInterceptTouchEvent(false);
                        break;
                }
                return false;
            }

            @Override
            public void onTouchEvent(@NonNull RecyclerView rv, @NonNull MotionEvent e) {}

            @Override
            public void onRequestDisallowInterceptTouchEvent(boolean disallowIntercept) {}
        });
        SwipeToReplyCallback swipeCallback = new SwipeToReplyCallback(
                requireContext(),
                position -> {
                    if (position >= 0) {
                        Object item = adapter.getItemAt(position);
                        if (item instanceof ChatMessageEntity) {
                            triggerReply((ChatMessageEntity) item);
                        }
                    }
                    return Unit.INSTANCE;
                }
        );
        new ItemTouchHelper(swipeCallback).attachToRecyclerView(binding.rvMessages);

        adapter.setOnSelectionChanged(count -> {
            if (count == 0) {
                finishActionMode();
            } else {
                ensureActionMode();
                if (messageActionMode != null) {
                    messageActionMode.setTitle(String.valueOf(count));
                    refreshActionModeMenu();
                }
            }
            return Unit.INSTANCE;
        });
        adapter.setOnQuotedClick(messageId -> {
            scrollToMessage(messageId);
            return Unit.INSTANCE;
        });

         binding.rvMessages.setAdapter(adapter);
         binding.rvMessages.setLayoutManager(new LinearLayoutManager(requireContext()));

        if (chatId != null && (chatId.startsWith("ai_assistant_") || "nelsen_assistant".equals(chatId))) {
            chatRepository.loadAssistantHistory(chatId);
        } else {
            chatRepository.syncMessages(chatId);
        }
        viewModel.loadMessages(chatId);
        viewModel.getMessages().observe(getViewLifecycleOwner(), messages -> {
            adapter.submitList(messages);
            if (!messages.isEmpty() && (messageActionMode == null))
                binding.rvMessages.smoothScrollToPosition(messages.size() - 1);
        });
    }

    private ChatMessageEntity replyingTo = null;

    private void triggerReply(ChatMessageEntity message) {
        if (message.getDeleted()) return;
        replyingTo = message;
        binding.replyPreview.setVisibility(View.VISIBLE);
        binding.tvReplyText.setText(previewOf(message));
        binding.tvReplySender.setText(message.getSenderName());
        binding.btnCancelReply.setOnClickListener(v -> clearReply());
        binding.etMessage.requestFocus();
    }

    private void clearReply() {
        replyingTo = null;
        if (binding != null) binding.replyPreview.setVisibility(View.GONE);
    }

    /** Human-readable stand-in for a message, so attachments never quote a raw URL. */
    private String previewOf(ChatMessageEntity message) {
        String type = message.getType();
        if ("image".equals(type)) return "\uD83D\uDCF7 Photo";
        if ("audio".equals(type)) return "\uD83C\uDFB5 Audio";
        if ("file".equals(type)) return "\uD83D\uDCC4 Document";
        return message.getMessage();
    }

    /**
     * WhatsApp-style ActionMode: reply / forward / delete as top-bar icons
     * while one or more messages are selected.
     */
    private void ensureActionMode() {
        if (messageActionMode != null || !(getActivity() instanceof AppCompatActivity)) return;
        messageActionMode = ((AppCompatActivity) requireActivity())
                .startSupportActionMode(new ActionMode.Callback() {
                    @Override
                    public boolean onCreateActionMode(ActionMode mode, Menu menu) {
                        mode.getMenuInflater().inflate(R.menu.chat_message_actions, menu);
                        return true;
                    }

                    @Override
                    public boolean onPrepareActionMode(ActionMode mode, Menu menu) {
                        refreshActionModeMenu(menu);
                        return true;
                    }

                    @Override
                    public boolean onActionItemClicked(ActionMode mode, MenuItem item) {
                        java.util.List<ChatMessageEntity> selected =
                                new ArrayList<>(adapter.selectedMessages());
                        if (selected.isEmpty()) return false;
                        int id = item.getItemId();
                        if (id == R.id.action_reply) {
                            triggerReply(selected.get(0));
                            mode.finish();
                            return true;
                        }
                        if (id == R.id.action_forward) {
                            // Finish selection UI first, then forward (selected already copied).
                            mode.finish();
                            forwardInApp(selected);
                            return true;
                        }
                        if (id == R.id.action_share) {
                            mode.finish();
                            shareExternally(selected);
                            return true;
                        }
                        if (id == R.id.action_delete) {
                            confirmDeleteSelected(selected);
                            return true;
                        }
                        return false;
                    }

                    @Override
                    public void onDestroyActionMode(ActionMode mode) {
                        messageActionMode = null;
                        if (adapter != null) adapter.clearSelection();
                    }
                });
    }

    private void refreshActionModeMenu() {
        if (messageActionMode != null) refreshActionModeMenu(messageActionMode.getMenu());
    }

    private void refreshActionModeMenu(Menu menu) {
        if (menu == null || adapter == null) return;
        java.util.List<ChatMessageEntity> selected = adapter.selectedMessages();
        String uid = FirebaseAuth.getInstance().getUid();
        boolean allMine = !selected.isEmpty();
        for (ChatMessageEntity m : selected) {
            if (uid == null || !uid.equals(m.getSenderId())) {
                allMine = false;
                break;
            }
        }
        MenuItem reply = menu.findItem(R.id.action_reply);
        MenuItem delete = menu.findItem(R.id.action_delete);
        if (reply != null) reply.setVisible(selected.size() == 1);
        if (delete != null) delete.setVisible(allMine);
    }

    private void finishActionMode() {
        if (messageActionMode != null) {
            ActionMode mode = messageActionMode;
            messageActionMode = null;
            mode.finish();
        } else if (adapter != null) {
            adapter.clearSelection();
        }
    }

    /** Forward into another chat (picker). Sends real content/type per message. */
    private void forwardInApp(java.util.List<ChatMessageEntity> selected) {
        if (selected == null || selected.isEmpty() || binding == null) return;
        final java.util.List<ChatMessageEntity> toForward = new ArrayList<>(selected);

        java.util.List<Chatroom> targets = new ArrayList<>();
        String uid = FirebaseAuth.getInstance().getUid();
        for (Chatroom r : loadedRooms) {
            if (r == null || r.getChatroomId() == null) continue;
            if (r.getChatroomId().equals(currentChatId)) continue;
            String type = r.getType() != null ? r.getType() : "direct";
            // Forward into other DMs (not system/AI rooms).
            if ("direct".equals(type)) {
                targets.add(r);
            }
        }
        if (targets.isEmpty()) {
            Toast.makeText(requireContext(),
                    "No other chats to forward to — share instead", Toast.LENGTH_SHORT).show();
            shareExternally(toForward);
            return;
        }

        com.google.android.material.bottomsheet.BottomSheetDialog dialog =
                new com.google.android.material.bottomsheet.BottomSheetDialog(requireContext());
        RecyclerView rv = new RecyclerView(requireContext());
        int pad = dp(12);
        rv.setPadding(pad, pad, pad, pad);
        rv.setLayoutManager(new LinearLayoutManager(requireContext()));
        ChatSearchAdapter picker = new ChatSearchAdapter(room -> {
            dialog.dismiss();
            if (room == null || room.getChatroomId() == null || viewModel == null) return;
            String me = FirebaseAuth.getInstance().getUid();
            if (me == null) {
                Toast.makeText(requireContext(), "Not signed in", Toast.LENGTH_SHORT).show();
                return;
            }
            String receiverId = room.getOtherUserId(me);
            forwardMessagesToRoom(room.getChatroomId(), receiverId, toForward);
        });
        rv.setAdapter(picker);
        picker.submit(targets);
        dialog.setContentView(rv);
        dialog.show();
    }

    /** Sends each selected message into [roomId] preserving type (text/image/file/audio). */
    private void forwardMessagesToRoom(
            String roomId,
            String receiverId,
            java.util.List<ChatMessageEntity> messages
    ) {
        if (messages.isEmpty()) return;
        final int[] remaining = {messages.size()};
        final boolean[] anyFail = {false};
        for (ChatMessageEntity m : messages) {
            if (m == null || m.getDeleted()) {
                if (--remaining[0] == 0) toastForwardResult(!anyFail[0]);
                continue;
            }
            String type = m.getType() != null ? m.getType() : "text";
            kotlin.jvm.functions.Function1<Boolean, Unit> done = ok -> {
                if (!ok) anyFail[0] = true;
                if (--remaining[0] == 0) toastForwardResult(!anyFail[0]);
                return Unit.INSTANCE;
            };
            if ("image".equals(type)) {
                viewModel.sendImageMessage(roomId, m.getMessage(), receiverId, done);
            } else if ("file".equals(type) || "audio".equals(type)) {
                viewModel.sendMediaMessage(roomId, m.getMessage(), type, receiverId, done);
            } else {
                viewModel.sendMessage(roomId, m.getMessage(), receiverId, done);
            }
        }
    }

    private void toastForwardResult(boolean ok) {
        if (getContext() == null) return;
        Toast.makeText(requireContext(),
                ok ? "Forwarded" : "Couldn't forward some messages", Toast.LENGTH_SHORT).show();
    }

    private void shareExternally(java.util.List<ChatMessageEntity> selected) {
        StringBuilder body = new StringBuilder();
        for (ChatMessageEntity m : selected) {
            if (body.length() > 0) body.append("\n\n");
            body.append(previewOf(m));
        }
        Intent share = new Intent(Intent.ACTION_SEND);
        share.setType("text/plain");
        if ("announcements".equals(currentChatId)) {
            body.append("\n\nhttps://nelsen-savannah.co.ke/chats/announcements");
        }
        share.putExtra(Intent.EXTRA_TEXT, body.toString());
        startActivity(Intent.createChooser(share, "Share"));
    }

    private void confirmDeleteSelected(java.util.List<ChatMessageEntity> selected) {
        new com.google.android.material.dialog.MaterialAlertDialogBuilder(requireContext())
                .setTitle(selected.size() == 1 ? "Delete message?" : "Delete " + selected.size() + " messages?")
                .setMessage("They will be replaced with \"This message was deleted\" for everyone.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Delete", (d, w) -> {
                    if (currentChatId == null) return;
                    for (ChatMessageEntity message : selected) {
                        if (replyingTo != null
                                && replyingTo.getMessageId().equals(message.getMessageId())) {
                            clearReply();
                        }
                        viewModel.deleteMessage(currentChatId, message, ok -> {
                            if (!ok && binding != null) {
                                Toast.makeText(requireContext(),
                                        "Couldn't delete — check Firestore rules allow message updates",
                                        Toast.LENGTH_LONG).show();
                            }
                            return Unit.INSTANCE;
                        });
                    }
                    finishActionMode();
                })
                .show();
    }

    private void copyToClipboard(String text) {
        ClipboardManager clipboard =
                (ClipboardManager) requireContext().getSystemService(Context.CLIPBOARD_SERVICE);
        if (clipboard == null) return;
        clipboard.setPrimaryClip(ClipData.newPlainText("message", text));
        Toast.makeText(requireContext(), "Copied", Toast.LENGTH_SHORT).show();
    }

    /** Jumps to the quoted original and flashes it; no-ops when it isn't loaded. */
    private void scrollToMessage(String messageId) {
        if (binding == null || adapter == null) return;
        int position = adapter.positionOf(messageId);
        if (position < 0) {
            Toast.makeText(requireContext(), "Original message not available", Toast.LENGTH_SHORT).show();
            return;
        }
        binding.rvMessages.smoothScrollToPosition(position);
        adapter.flashMessage(messageId);
    }

    private void setupSendAction(String chatId, Chatroom chatroom) {
        binding.btnSend.setOnClickListener(v -> {
            String msg = binding.etMessage.getText().toString().trim();
            if (!msg.isEmpty() && !com.app.nisisiafrica.Utils.Connectivity.isOnline(requireContext())) {
                Toast.makeText(requireContext(), "You're offline — message not sent", Toast.LENGTH_SHORT).show();
                return;
            }
            if (!msg.isEmpty()) {
                binding.etMessage.setText("");
                ChatMessageEntity replyTarget = replyingTo;
                clearReply();
                String currentUserId = FirebaseAuth.getInstance().getUid();
                String receiverId = ("group".equals(chatroom.getType()) || "system".equals(chatroom.getType()) || "ai".equals(chatroom.getType()))
                        ? null : chatroom.getOtherUserId(currentUserId);
                viewModel.sendMessage(chatId, msg, receiverId, replyTarget, success -> {
                    if (!success) {
                        String failure = "ai".equals(chatroom.getType())
                                ? com.app.nisisiafrica.data.Repository.ChatRepository.assistantError()
                                : null;
                        Toast.makeText(
                                requireContext(),
                                failure == null || failure.isEmpty() ? "Message not sent" : failure,
                                Toast.LENGTH_SHORT
                        ).show();
                    }
                    if (success && !"ai".equals(chatroom.getType())) {
                        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
                        user.getIdToken(false).addOnSuccessListener(result -> {
                            String token = "Bearer " + result.getToken();
                            ChatNotificationRequest request = new ChatNotificationRequest(
                                    receiverId == null ? "" : receiverId,
                                    msg,
                                    chatId
                            );
                            NotificationApiService apiService = ApiClient.getClient().create(NotificationApiService.class);
                            apiService.sendChatNotification(token, request)
                                    .enqueue(new Callback<NotificationResponse>() {
                                        @Override
                                        public void onResponse(Call<NotificationResponse> call, Response<NotificationResponse> response) {
                                            if (!response.isSuccessful()) Log.w("ChatNotif", "Notification HTTP " + response.code());
                                        }
                                        @Override
                                        public void onFailure(Call<NotificationResponse> call, Throwable t) {
                                            Log.e("ChatNotif", "Failed", t);
                                        }
                                    });
                        });
                    }
                    return Unit.INSTANCE;
                });
            }
        });
    }

//    private void setupSendAction(String chatId) {
//        binding.btnSend.setOnClickListener(v -> {
//            String msg = binding.etMessage.getText().toString().trim();
//            if (!msg.isEmpty()) {
//                binding.etMessage.setText("");
//                viewModel.sendMessage(chatId, msg, success -> {
//                    if (!success) {
//                        Toast.makeText(requireContext(), "Message not sent", Toast.LENGTH_SHORT).show();
//                    }
//                    FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
//                    user.getIdToken(false).addOnSuccessListener(result -> {
//                        String token = "Bearer " + result.getToken();
//                        Chatroom chatroom = new Chatroom();
//                        ChatNotificationRequest request = new ChatNotificationRequest(
//                                chatroom.getOtherUserId(chatId),
//                                msg,      // the message content
//                                chatId    // your conversation/chat room ID
//                        );
//
//                        NotificationApiService apiService = ApiClient.getClient().create(NotificationApiService.class);
//
//                        apiService.sendChatNotification(token, request)
//                                .enqueue(new Callback<>() {
//                                    @Override
//                                    public void onResponse(Call<NotificationResponse> call,
//                                                           Response<NotificationResponse> response) {
//                                        // silent, no need to handle
//                                    }
//
//                                    @Override
//                                    public void onFailure(Call<NotificationResponse> call, Throwable t) {
//                                        Log.e("ChatNotif", "Failed to send notification", t);
//                                    }
//                                });
//                    });
//                    return Unit.INSTANCE;
//                });
//
//            }
//        });
//    }

    private void setupGlobalClickListeners() {
        binding.allChatInfo.setOnClickListener(v -> openPartnerProfile());
        binding.icBack.setOnClickListener(v -> showChatList());
    }

    /** Opens the conversation partner's full profile. No-op for system/AI rooms. */
    private void openPartnerProfile() {
        if (selectedOtherUserId == null) return;
        Intent intent = new Intent(getActivity(), ProfileActivity.class);
        intent.putExtra(selectedIsMentor ? Constants.MENTOR_ID : Constants.USER_ID, selectedOtherUserId);
        startActivity(intent);
    }

    /** Translucent header + composer over full-bleed messages (Home-style glass wash). */
    private void setupChatGlassChrome() {
        if (binding == null || getActivity() == null) return;
        if (binding.chatHeaderBlur == null || binding.chatComposerBlur == null) return;
        binding.chatHeaderBlur.setBackgroundResource(R.drawable.bg_glass_bar);
        binding.chatComposerBlur.setBackgroundResource(R.drawable.bg_glass_bar);

        if (binding.llHeader != null) {
            ViewCompat.setOnApplyWindowInsetsListener(binding.llHeader, (v, insets) -> {
                Insets bars = insets.getInsets(WindowInsetsCompat.Type.statusBars());
                v.setPadding(v.getPaddingLeft(), bars.top + dp(10), v.getPaddingRight(), dp(12));
                v.post(this::syncMessageListGlassPadding);
                return insets;
            });
        }
        View chatSpacer = binding.getRoot().findViewById(R.id.chatTopSpacer);
        if (chatSpacer != null) {
            ViewCompat.setOnApplyWindowInsetsListener(chatSpacer, (v, insets) -> {
                int status = insets.getInsets(WindowInsetsCompat.Type.statusBars()).top;
                ViewGroup.LayoutParams lp = v.getLayoutParams();
                lp.height = status + dp(52);
                v.setLayoutParams(lp);
                return insets;
            });
            ViewCompat.requestApplyInsets(chatSpacer);
        }
        if (binding.bottomChatBar != null) {
            ViewCompat.setOnApplyWindowInsetsListener(binding.bottomChatBar, (v, insets) -> {
                Insets bars = insets.getInsets(WindowInsetsCompat.Type.navigationBars());
                Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
                // MainActivity already lifts the root by IME height — only pad nav bar when keyboard is closed.
                int bottomPad = ime.bottom > 0 ? dp(8) : dp(8) + bars.bottom;
                v.setPadding(v.getPaddingLeft(), dp(8), v.getPaddingRight(), bottomPad);
                v.post(this::syncMessageListGlassPadding);
                return insets;
            });
            ViewCompat.requestApplyInsets(binding.bottomChatBar);
        }
        if (binding.chatHeaderBlur != null) {
            binding.chatHeaderBlur.addOnLayoutChangeListener(
                    (v, l, t, r, b, ol, ot, or, ob) -> syncMessageListGlassPadding());
        }
        if (binding.chatComposerBlur != null) {
            binding.chatComposerBlur.addOnLayoutChangeListener(
                    (v, l, t, r, b, ol, ot, or, ob) -> syncMessageListGlassPadding());
        }
        if (binding.chatDetailContainer != null) {
            ViewCompat.requestApplyInsets(binding.chatDetailContainer);
        }
        syncMessageListGlassPadding();
    }

    /** Keep messages scrolling under glass chrome without content sitting behind controls. */
    private void syncMessageListGlassPadding() {
        if (binding == null || binding.rvMessages == null) return;
        int top = dp(12);
        if (binding.chatHeaderBlur != null && binding.chatHeaderBlur.getHeight() > 0) {
            top = binding.chatHeaderBlur.getHeight() + dp(8);
        }
        int bottom = dp(12);
        if (binding.chatComposerBlur != null && binding.chatComposerBlur.getHeight() > 0) {
            bottom = binding.chatComposerBlur.getHeight() + dp(8);
        }
        binding.rvMessages.setPadding(
                binding.rvMessages.getPaddingLeft(),
                top,
                binding.rvMessages.getPaddingRight(),
                bottom);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    /** Shows the open conversation and hides the bottom nav so the input has room. */
    private void showChatDetail() {
        showChatDetail(false);
    }

    private boolean isTwoPane() {
        return getResources().getConfiguration().smallestScreenWidthDp >= 600;
    }

    private void showChatDetail(boolean keepBottomNav) {
        if (binding == null) return;
        isChatOpen = true;
        // Tablets keep the master conversation list visible beside the detail pane.
        binding.chatListContainer.setVisibility(isTwoPane() ? View.VISIBLE : View.GONE);
        binding.chatDetailContainer.setVisibility(View.VISIBLE);
        binding.chatDetailContainer.post(() -> {
            if (binding == null) return;
            binding.chatDetailContainer.setTranslationX(binding.chatDetailContainer.getWidth());
            binding.chatDetailContainer.animate()
                    .translationX(0f)
                    .setDuration(320)
                    .setInterpolator(new android.view.animation.DecelerateInterpolator(1.6f))
                    .start();
        });
        if (getActivity() instanceof MainActivity) {
            // Keep global navigation available in two-pane mode and in the assistant chat.
            ((MainActivity) getActivity()).setChatConversationOpen(true, isTwoPane() || keepBottomNav);
        }
        ViewCompat.requestApplyInsets(binding.chatDetailContainer);
        binding.chatDetailContainer.post(this::syncMessageListGlassPadding);
    }

    /** Returns to the conversation list. */
    private void showChatList() {
        if (binding == null) return;
        isChatOpen = false;
        currentChatId = null;
        hideKeyboard();
        binding.chatDetailContainer.animate()
                .translationX(binding.chatDetailContainer.getWidth())
                .setDuration(280)
                .setInterpolator(new android.view.animation.AccelerateInterpolator(1.2f))
                .withEndAction(() -> {
                    if (binding == null) return;
                    binding.chatDetailContainer.setVisibility(View.GONE);
                    binding.chatDetailContainer.setTranslationX(0f);
                })
                .start();
        binding.chatListContainer.setVisibility(View.VISIBLE);
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).setChatConversationOpen(false);
        }
        Util.saveState(Constants.IS_MENTOR, false);
        userData = null;
        selectedOtherUserId = null;
        clearReply();
        finishActionMode();
    }

    private void handleUserMetadata() {
        FirebaseUser user = FirebaseAuth.getInstance().getCurrentUser();
        if (user != null && joinedAT.isEmpty()) {
            Date createdAtDate = new Date(user.getMetadata().getCreationTimestamp());
            Util.saveState(Constants.USER_CREATED_AT, createdAtDate.toString());
        }
    }

    private void setupBackNavigation() {
        // Disabled by default; only intercepts back while the chat tab is the
        // visible fragment. Otherwise Home's back press would never exit the app.
        backCallback = new OnBackPressedCallback(false) {
            @Override
            public void handleOnBackPressed() {
                if (messageActionMode != null) {
                    finishActionMode();
                } else if (isChatOpen) {
                    showChatList();
                } else if (getActivity() instanceof MainActivity) {
                    ((MainActivity) getActivity()).navigateToHomeTab();
                }
            }
        };
        requireActivity().getOnBackPressedDispatcher().addCallback(getViewLifecycleOwner(), backCallback);
    }

    @Override
    public void onHiddenChanged(boolean hidden) {
        super.onHiddenChanged(hidden);
        if (backCallback != null) backCallback.setEnabled(!hidden);
        if (!hidden && pagedAdapter != null) pagedAdapter.refresh();
    }

    @Override
    public void onResume() {
        super.onResume();
        if (pagedAdapter != null) pagedAdapter.refresh();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        // Sync back-handling to actual visibility once the preload show/hide settles.
        view.post(() -> {
            if (backCallback != null) backCallback.setEnabled(!isHidden());
        });
    }

    private void hideKeyboard() {
        if (getActivity() == null) return;
        View view = binding != null ? binding.etMessage : getActivity().getCurrentFocus();
        if (view == null) view = getActivity().getCurrentFocus();
        if (view == null) return;
        InputMethodManager imm = (InputMethodManager) getActivity().getSystemService(Context.INPUT_METHOD_SERVICE);
        if (imm != null) imm.hideSoftInputFromWindow(view.getWindowToken(), 0);
        view.clearFocus();
    }

    @Override
    public void onDestroyView() {
        if (chatRepository != null) {
            chatRepository.clearSyncListener();
        }
        binding = null;
        super.onDestroyView();
    }
}
