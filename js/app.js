import { Store } from "./store.js";
import {
  validateImageFile,
  loadFaceModels,
  extractFaceEmbedding,
  fileToCompressedDataUrl,
} from "./faceEngine.js";

const els = {
  modePill: document.getElementById("modePill"),
  mainNav: document.getElementById("mainNav"),
  userActions: document.getElementById("userActions"),
  demoSwitcherWrap: document.getElementById("demoSwitcherWrap"),
  demoAccountSelect: document.getElementById("demoAccountSelect"),
  headerAvatar: document.getElementById("headerAvatar"),
  headerName: document.getElementById("headerName"),
  logoutBtn: document.getElementById("logoutBtn"),
  toastContainer: document.getElementById("toastContainer"),

  authView: document.getElementById("authView"),
  appView: document.getElementById("appView"),
  signupForm: document.getElementById("signupForm"),
  loginForm: document.getElementById("loginForm"),

  aiStatus: document.getElementById("aiStatus"),
  dropzone: document.getElementById("dropzone"),
  photoInput: document.getElementById("photoInput"),
  browseBtn: document.getElementById("browseBtn"),
  dropzoneEmpty: document.getElementById("dropzoneEmpty"),
  previewWrap: document.getElementById("previewWrap"),
  previewImage: document.getElementById("previewImage"),
  scanOverlay: document.getElementById("scanOverlay"),
  scanLabel: document.getElementById("scanLabel"),
  clearPhotoBtn: document.getElementById("clearPhotoBtn"),
  scanMatchBtn: document.getElementById("scanMatchBtn"),

  resultEmpty: document.getElementById("resultEmpty"),
  todayStats: document.getElementById("todayStats"),
  matchResultContent: document.getElementById("matchResultContent"),

  matchesBadge: document.getElementById("matchesBadge"),
  notifBadge: document.getElementById("notifBadge"),
  privateMatchesList: document.getElementById("privateMatchesList"),
  notificationsList: document.getElementById("notificationsList"),
  markAllReadBtn: document.getElementById("markAllReadBtn"),
  publicFeedList: document.getElementById("publicFeedList"),
};

let currentUser = null;
let selectedImageDataUrl = null;
let latestMatchId = null;
let unsubscribeRealtime = null;

function showToast(msg, type = "info") {
  const div = document.createElement("div");
  div.className = `toast ${type}`;
  div.textContent = msg;
  els.toastContainer.appendChild(div);
  setTimeout(() => div.remove(), 4500);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "এইমাত্র";
  }
}

function genderLabel(g) {
  return g === "female" ? "👧 মেয়ে" : "👦 ছেলে";
}

function setAiStatus(state, text) {
  const dotClass = state === "loading" ? "loading" : state === "fallback" ? "fallback" : "";
  els.aiStatus.innerHTML = `<span class="dot ${dotClass}"></span><span>${escapeHtml(text)}</span>`;
}

// ---------- AUTH & NAVIGATION ----------

function switchAuthMode(mode) {
  document.querySelectorAll(".auth-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.authMode === mode);
  });
  els.signupForm.classList.toggle("hidden", mode !== "signup");
  els.loginForm.classList.toggle("hidden", mode !== "login");
}

function switchTab(tab) {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  ["upload", "matches", "notifications", "feed"].forEach((t) => {
    document.getElementById(`tab-${t}`).classList.toggle("hidden", t !== tab);
  });
  renderAll();
}

function attachRealtime(user) {
  if (unsubscribeRealtime) {
    unsubscribeRealtime();
    unsubscribeRealtime = null;
  }
  if (!user || !Store.isCloud) return;

  unsubscribeRealtime = Store.subscribeRealtime(user.id, (evt) => {
    if (evt.kind === "notification" && evt.payload?.message) {
      showToast(`🔔 ${evt.payload.message}`, "success");
    }
    renderAll();
  });
}

async function renderDemoSwitcher(user) {
  if (Store.isCloud) {
    els.demoSwitcherWrap.classList.add("hidden");
    return;
  }
  els.demoSwitcherWrap.classList.remove("hidden");
  const users = await Store.getAllUsers();
  els.demoAccountSelect.innerHTML = users
    .map(
      (u) =>
        `<option value="${u.id}" ${u.id === user.id ? "selected" : ""}>সুইচ: ${escapeHtml(
          u.name
        )} (${u.gender === "female" ? "মেয়ে" : "ছেলে"})</option>`
    )
    .join("");
}

async function renderAll() {
  currentUser = await Store.getCurrentUser();
  if (!currentUser) {
    if (unsubscribeRealtime) {
      unsubscribeRealtime();
      unsubscribeRealtime = null;
    }
    els.authView.classList.remove("hidden");
    els.appView.classList.add("hidden");
    els.mainNav.classList.add("hidden");
    els.userActions.classList.add("hidden");
    return;
  }

  els.authView.classList.add("hidden");
  els.appView.classList.remove("hidden");
  els.mainNav.classList.remove("hidden");
  els.userActions.classList.remove("hidden");

  els.headerAvatar.src = currentUser.avatar;
  els.headerName.textContent = currentUser.name;
  await renderDemoSwitcher(currentUser);

  const [myMatches, notifs, stats, publicFeed] = await Promise.all([
    Store.getMyMatches(currentUser.id),
    Store.getNotifications(currentUser.id),
    Store.getTodayStats(),
    Store.getPublicFeed(currentUser.id),
  ]);

  const unreadCount = notifs.filter((n) => !n.read).length;

  els.matchesBadge.textContent = myMatches.length;
  els.matchesBadge.classList.toggle("hidden", myMatches.length === 0);

  els.notifBadge.textContent = unreadCount;
  els.notifBadge.classList.toggle("hidden", unreadCount === 0);

  els.todayStats.innerHTML = `
    <span class="stat-pill">📸 আজকের ছবি: <strong>${stats.total}</strong></span>
    <span class="stat-pill">👦 ছেলে: <strong>${stats.males}</strong></span>
    <span class="stat-pill">👧 মেয়ে: <strong>${stats.females}</strong></span>
  `;

  if (latestMatchId) {
    const found = myMatches.find((m) => m.id === latestMatchId);
    if (found) renderLatestMatchResult(found, currentUser);
  }
  renderPrivateMatches(myMatches, currentUser);
  renderNotifications(notifs);
  renderPublicFeed(publicFeed, currentUser);
}

// ---------- MATCH CARD BUILDER ----------

function buildMatchCardHtml(match, user, { isFeed = false } = {}) {
  const isA = match.userAId === user.id;
  const me = isA ? match.userA : match.userB;
  const partner = isA ? match.userB : match.userA;
  const myPhoto = isA ? match.photoAUrl : match.photoBUrl;
  const partnerPhoto = isA ? match.photoBUrl : match.photoAUrl;

  const leftUser = isFeed ? match.userA : me;
  const rightUser = isFeed ? match.userB : partner;
  const leftPhoto = isFeed ? match.photoAUrl : myPhoto;
  const rightPhoto = isFeed ? match.photoBUrl : partnerPhoto;

  const myPublicApproved = isA ? match.publicApprovedByA : match.publicApprovedByB;
  const partnerPublicApproved = isA ? match.publicApprovedByB : match.publicApprovedByA;

  const relationBadge =
    match.matchType === "friendship"
      ? `<span class="status-pill private">🤝 বন্ধুত্বের ম্যাচ</span>`
      : `<span class="status-pill private">💞 প্রাইভেট ফেস ম্যাচ</span>`;

  let visibilityBadge = `<span class="status-pill private">🔒 শুধুমাত্র আপনারা দুজন</span>`;
  if (match.isPublic) {
    visibilityBadge = `<span class="status-pill public">🌍 দুজনের সম্মতিতে পাবলিক</span>`;
  } else if (myPublicApproved && !partnerPublicApproved) {
    visibilityBadge = `<span class="status-pill pending">⏳ ${escapeHtml(partner?.name || "পার্টনার")}-এর সম্মতির অপেক্ষায়</span>`;
  } else if (!myPublicApproved && partnerPublicApproved) {
    visibilityBadge = `<span class="status-pill pending">✨ ${escapeHtml(partner?.name || "পার্টনার")} পাবলিক করতে চান!</span>`;
  }

  let actionsHtml = "";
  if (isFeed) {
    const cheered = (match.cheeredBy || []).includes(user.id);
    actionsHtml = `
      <div class="feed-reactions">
        <span class="muted">দুজনের সম্মতিতে প্রকাশিত • ${formatTime(match.createdAt)}</span>
        <button class="btn ${cheered ? "btn-primary" : "btn-outline"} btn-sm" data-action="cheer" data-match-id="${match.id}">
          💖 শুভেচ্ছা (${match.cheers || 0})
        </button>
      </div>
    `;
  } else {
    let friendBtn = "";
    if (match.friendStatus === "friends") {
      friendBtn = `<button class="btn btn-success btn-sm" disabled>✅ আপনারা বন্ধু</button>`;
    } else if (match.friendStatus === "pending" && match.friendRequestedBy === user.id) {
      friendBtn = `<button class="btn btn-outline btn-sm" disabled>⏳ ফ্রেন্ড রিকোয়েস্ট পাঠানো হয়েছে</button>`;
    } else if (match.friendStatus === "pending" && match.friendRequestedBy !== user.id) {
      friendBtn = `<button class="btn btn-success btn-sm" data-action="friend" data-match-id="${match.id}">🤝 বন্ধুত্ব গ্রহণ করুন</button>`;
    } else {
      friendBtn = `<button class="btn btn-primary btn-sm" data-action="friend" data-match-id="${match.id}">🤝 বন্ধু হওয়ার রিকোয়েস্ট পাঠান</button>`;
    }

    let publicBtn = "";
    if (match.isPublic) {
      publicBtn = `<button class="btn btn-outline btn-sm" data-action="goto-feed">🌍 পাবলিক ফিডে দেখুন</button>`;
    } else if (!myPublicApproved && partnerPublicApproved) {
      publicBtn = `<button class="btn btn-success btn-sm" data-action="public" data-match-id="${match.id}">✅ সম্মতি দিন ও পাবলিক করুন</button>`;
    } else if (myPublicApproved && !partnerPublicApproved) {
      publicBtn = `<button class="btn btn-outline btn-sm" disabled>⏳ পার্টনারের অনুমতির অপেক্ষায়</button>`;
    } else {
      publicBtn = `<button class="btn btn-outline btn-sm" data-action="public" data-match-id="${match.id}">🌍 দুজনের সম্মতিতে পাবলিক করুন</button>`;
    }

    actionsHtml = `<div class="match-actions">${friendBtn}${publicBtn}</div>`;
  }

  return `
    <article class="card">
      <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
        ${relationBadge}
        ${visibilityBadge}
      </div>

      <div class="match-duo">
        <div class="match-person">
          <img class="match-photo" src="${leftPhoto}" alt="${escapeHtml(leftUser?.name || "User")}" />
          <div class="match-person-name">${escapeHtml(leftUser?.name || "ইউজার")}</div>
          <div class="match-person-tag">${genderLabel(leftUser?.gender)}</div>
        </div>

        <div class="match-score-ring">
          <span class="match-score-num">${match.similarity}%</span>
          <span class="match-score-label">ফেস ম্যাচ</span>
        </div>

        <div class="match-person">
          <img class="match-photo" src="${rightPhoto}" alt="${escapeHtml(rightUser?.name || "User")}" />
          <div class="match-person-name">${escapeHtml(rightUser?.name || "ইউজার")}</div>
          <div class="match-person-tag">${genderLabel(rightUser?.gender)}</div>
        </div>
      </div>

      ${
        !isFeed
          ? `<p class="muted" style="text-align:center;">
              ${escapeHtml(partner?.name || "ইউজার")}-এর ছবির সাথে আপনার ছবির <strong>${match.similarity}%</strong> মিল পাওয়া গেছে — আপনারা চাইলে বন্ধু হতে পারেন!
            </p>`
          : ""
      }

      ${actionsHtml}
    </article>
  `;
}

function renderLatestMatchResult(match, user) {
  els.resultEmpty.classList.add("hidden");
  els.matchResultContent.classList.remove("hidden");
  const partner = match.userAId === user.id ? match.userB : match.userA;

  const demoTip = !Store.isCloud
    ? `<div class="privacy-note" style="margin-top:14px; margin-bottom:0;">
        <span>💡</span>
        <span>ডেমো টিপ: উপরের ড্রপডাউন থেকে <strong>${escapeHtml(partner?.name || "")}</strong> অ্যাকাউন্টে সুইচ করলে তার নোটিফিকেশন দেখতে এবং পাবলিক করার সম্মতি দিতে পারবেন!</span>
      </div>`
    : "";

  els.matchResultContent.innerHTML = `
    <div style="margin-bottom:12px;">
      <h3>🎉 প্রাইভেট ম্যাচ পাওয়া গেছে!</h3>
      <p class="muted">${escapeHtml(partner?.name || "ইউজার")}-এর কাছেও একটি প্রাইভেট নোটিফিকেশন পাঠানো হয়েছে।</p>
    </div>
    ${buildMatchCardHtml(match, user)}
    ${demoTip}
  `;
}

function renderPrivateMatches(matches, user) {
  if (matches.length === 0) {
    els.privateMatchesList.innerHTML = `
      <div class="card empty-state" style="grid-column:1/-1;">
        <div class="empty-emoji">🔒</div>
        <h3>এখনো কোনো প্রাইভেট ম্যাচ নেই</h3>
        <p class="muted">“ম্যাচ খুঁজুন” ট্যাবে গিয়ে আপনার একটি ছবি আপলোড করলেই আজকের ছবির সাথে AI ম্যাচিং শুরু হবে।</p>
      </div>
    `;
    return;
  }
  els.privateMatchesList.innerHTML = matches.map((m) => buildMatchCardHtml(m, user)).join("");
}

function renderNotifications(notifs) {
  if (notifs.length === 0) {
    els.notificationsList.innerHTML = `
      <div class="card empty-state">
        <div class="empty-emoji">🔔</div>
        <h3>কোনো নোটিফিকেশন নেই</h3>
        <p class="muted">কেউ আপনার সাথে ফেস ম্যাচ করলে বা ফ্রেন্ড রিকোয়েস্ট পাঠালে এখানে দেখতে পাবেন।</p>
      </div>
    `;
    return;
  }

  const iconMap = {
    new_match: "✨",
    friend_request: "🤝",
    friend_accepted: "🎉",
    public_request: "🌍",
    public_live: "✅",
  };

  els.notificationsList.innerHTML = notifs
    .map(
      (n) => `
      <div class="notif-item ${n.read ? "" : "unread"}">
        <div class="notif-left">
          <div class="notif-icon">${iconMap[n.type] || "🔔"}</div>
          <div>
            <div>${escapeHtml(n.message)}</div>
            <div class="notif-time">${formatTime(n.createdAt)}</div>
          </div>
        </div>
        <button class="btn btn-outline btn-sm" data-action="view-matches">দেখুন</button>
      </div>
    `
    )
    .join("");
}

function renderPublicFeed(feed, user) {
  if (feed.length === 0) {
    els.publicFeedList.innerHTML = `
      <div class="card empty-state" style="grid-column:1/-1;">
        <div class="empty-emoji">🌍</div>
        <h3>পাবলিক ফিডে এখনো কোনো পোস্ট নেই</h3>
        <p class="muted">দুজন ম্যাচ পার্টনার একসাথে সম্মতি দিলেই কেবল তাদের ম্যাচ এখানে প্রকাশিত হয়।</p>
      </div>
    `;
    return;
  }
  els.publicFeedList.innerHTML = feed.map((m) => buildMatchCardHtml(m, user, { isFeed: true })).join("");
}

// ---------- PHOTO UPLOAD & AI SCAN ----------

async function handleSelectedFile(file) {
  const check = validateImageFile(file);
  if (!check.ok) {
    showToast(check.error, "error");
    return;
  }

  try {
    selectedImageDataUrl = await fileToCompressedDataUrl(file);
    els.previewImage.src = selectedImageDataUrl;
    els.dropzoneEmpty.classList.add("hidden");
    els.previewWrap.classList.remove("hidden");
    els.scanMatchBtn.disabled = false;
  } catch (err) {
    showToast(err.message || "ছবি লোড করা যায়নি।", "error");
  }
}

function clearPhotoSelection() {
  selectedImageDataUrl = null;
  els.photoInput.value = "";
  els.previewImage.src = "";
  els.previewWrap.classList.add("hidden");
  els.dropzoneEmpty.classList.remove("hidden");
  els.scanMatchBtn.disabled = true;
}

async function runScanAndMatch() {
  if (!currentUser || !selectedImageDataUrl) return;
  const targetGender = document.querySelector('input[name="targetGender"]:checked')?.value || "female";

  els.scanMatchBtn.disabled = true;
  els.scanOverlay.classList.remove("hidden");
  els.scanLabel.textContent = "AI দিয়ে আপনার মুখ স্ক্যান হচ্ছে...";

  try {
    await new Promise((r) => setTimeout(r, 400));
    const { embedding, engine } = await extractFaceEmbedding(els.previewImage);

    els.scanLabel.textContent = "আজকের ছবিগুলোর সাথে ম্যাচ খোঁজা হচ্ছে...";
    const res = await Store.uploadAndFindMatch({
      userId: currentUser.id,
      imageDataUrl: selectedImageDataUrl,
      embedding,
      targetGender,
    });

    if (!res.matchId) {
      showToast("আপনার ছবি আজকের লিস্টে সেভ হয়েছে! নির্বাচিত জেন্ডারের অন্য কেউ আজ ছবি আপলোড করলেই ম্যাচ হয়ে যাবে।", "info");
      await renderAll();
    } else {
      latestMatchId = res.matchId;
      const engineText = engine === "ai-neural" ? "AI ফেস স্ক্যান" : "ভেক্টর ম্যাচিং";
      showToast(`${engineText} সম্পন্ন! ${res.partnerName}-এর সাথে ${res.similarity}% মিল পাওয়া গেছে।`, "success");
      await renderAll();
    }
  } catch (err) {
    console.error(err);
    showToast(err.message || "স্ক্যান করতে সমস্যা হয়েছে।", "error");
  } finally {
    els.scanOverlay.classList.add("hidden");
    els.scanMatchBtn.disabled = false;
  }
}

// ---------- EVENT LISTENERS ----------

document.querySelectorAll(".auth-tab").forEach((btn) => {
  btn.addEventListener("click", () => switchAuthMode(btn.dataset.authMode));
});

document.querySelectorAll("[data-quick-login]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    try {
      const user = await Store.login({ email: btn.dataset.quickLogin, password: "" });
      showToast(`স্বাগতম, ${user.name}!`, "success");
      latestMatchId = null;
      attachRealtime(user);
      await renderAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
});

els.signupForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = els.signupForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  try {
    const name = document.getElementById("signupName").value;
    const email = document.getElementById("signupEmail").value;
    const password = document.getElementById("signupPassword").value;
    const gender = document.querySelector('input[name="signupGender"]:checked').value;
    const allowMatching = document.getElementById("signupConsent").checked;

    const user = await Store.signup({ name, email, password, gender, allowMatching });
    showToast(`Lovebook-এ স্বাগতম, ${user.name}!`, "success");
    latestMatchId = null;

    const defaultTarget = gender === "male" ? "female" : "male";
    const radio = document.querySelector(`input[name="targetGender"][value="${defaultTarget}"]`);
    if (radio) radio.checked = true;

    attachRealtime(user);
    await renderAll();
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    submitBtn.disabled = false;
  }
});

els.loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = els.loginForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  try {
    const email = document.getElementById("loginEmail").value;
    const password = document.getElementById("loginPassword").value;
    const user = await Store.login({ email, password });
    showToast(`স্বাগতম, ${user.name}!`, "success");
    latestMatchId = null;
    attachRealtime(user);
    await renderAll();
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    submitBtn.disabled = false;
  }
});

els.logoutBtn.addEventListener("click", async () => {
  await Store.logout();
  clearPhotoSelection();
  latestMatchId = null;
  els.resultEmpty.classList.remove("hidden");
  els.matchResultContent.classList.add("hidden");
  await renderAll();
});

els.demoAccountSelect.addEventListener("change", async (e) => {
  const switched = await Store.switchDemoUser(e.target.value);
  if (switched) {
    showToast(`এখন আপনি ${switched.name} হিসেবে দেখছেন`, "info");
    latestMatchId = null;
    els.resultEmpty.classList.remove("hidden");
    els.matchResultContent.classList.add("hidden");
    await renderAll();
  }
});

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

document.getElementById("brandHome").addEventListener("click", () => {
  if (currentUser) switchTab("upload");
});

els.browseBtn.addEventListener("click", () => els.photoInput.click());
els.dropzone.addEventListener("click", (e) => {
  if (e.target === els.dropzone || e.target.closest("#dropzoneEmpty")) {
    els.photoInput.click();
  }
});

els.photoInput.addEventListener("change", (e) => {
  if (e.target.files?.[0]) handleSelectedFile(e.target.files[0]);
});

els.dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  els.dropzone.classList.add("dragover");
});
els.dropzone.addEventListener("dragleave", () => els.dropzone.classList.remove("dragover"));
els.dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  els.dropzone.classList.remove("dragover");
  if (e.dataTransfer.files?.[0]) handleSelectedFile(e.dataTransfer.files[0]);
});

els.clearPhotoBtn.addEventListener("click", clearPhotoSelection);
els.scanMatchBtn.addEventListener("click", runScanAndMatch);

els.markAllReadBtn.addEventListener("click", async () => {
  if (!currentUser) return;
  await Store.markAllNotificationsRead(currentUser.id);
  showToast("সব নোটিফিকেশন পড়া হয়েছে।", "info");
  await renderAll();
});

document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn || !currentUser) return;

  const action = btn.dataset.action;
  const matchId = btn.dataset.matchId;

  try {
    if (action === "friend" && matchId) {
      btn.disabled = true;
      const updated = await Store.sendOrAcceptFriend(matchId, currentUser.id);
      if (updated?.friendStatus === "friends") {
        showToast("বন্ধুত্ব সফলভাবে সম্পন্ন হয়েছে! 🎉", "success");
      } else {
        showToast("ফ্রেন্ড রিকোয়েস্ট পাঠানো হয়েছে!", "success");
      }
      await renderAll();
    } else if (action === "public" && matchId) {
      btn.disabled = true;
      const updated = await Store.approvePublicPost(matchId, currentUser.id);
      if (updated?.isPublic) {
        showToast("দুজনের সম্মতিতে ম্যাচটি এখন পাবলিক ফিডে প্রকাশিত! 🌍", "success");
      } else {
        showToast("পাবলিক করার রিকোয়েস্ট পাঠানো হয়েছে। পার্টনার সম্মতি দিলেই পাবলিক হবে।", "info");
      }
      await renderAll();
    } else if (action === "cheer" && matchId) {
      await Store.toggleCheer(matchId, currentUser.id);
      await renderAll();
    } else if (action === "goto-feed") {
      switchTab("feed");
    } else if (action === "view-matches") {
      await Store.markAllNotificationsRead(currentUser.id);
      switchTab("matches");
    }
  } catch (err) {
    showToast(err.message || "অ্যাকশন সম্পন্ন করা যায়নি।", "error");
    btn.disabled = false;
  }
});

// ---------- INIT ----------
async function init() {
  if (Store.isCloud) {
    els.modePill.textContent = "Multi-User Cloud";
    els.modePill.classList.add("cloud");
    document.querySelector(".demo-hint")?.classList.add("hidden");
  }
  const user = await Store.getCurrentUser();
  if (user) attachRealtime(user);
  await renderAll();
  loadFaceModels(setAiStatus);
}

init();
