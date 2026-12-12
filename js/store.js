import { CONFIG, isCloudMode } from "./config.js";
import { computeMatchPercentage, normalizeVector } from "./faceEngine.js";

const STORAGE_KEY = "lovebook_demo_db_v1";

function uid(prefix = "id") {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function makePortraitSvg(name, bg1, bg2, accent, isFemale) {
  const hair = isFemale
    ? `<path d="M55 120 C50 60, 150 60, 145 120 L152 175 C135 165, 65 165, 48 175 Z" fill="#23192d"/>`
    : `<path d="M62 98 C65 58, 135 58, 138 98 C128 84, 72 84, 62 98 Z" fill="#1e1b2e"/>`;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg1}"/>
          <stop offset="100%" stop-color="${bg2}"/>
        </linearGradient>
      </defs>
      <rect width="200" height="200" fill="url(#g)"/>
      <circle cx="100" cy="185" r="64" fill="${accent}" opacity="0.92"/>
      ${hair}
      <circle cx="100" cy="104" r="36" fill="#f6d5be"/>
      <circle cx="87" cy="100" r="3.6" fill="#1f2433"/>
      <circle cx="113" cy="100" r="3.6" fill="#1f2433"/>
      <path d="M88 117 Q100 127 112 117" stroke="#c85a6a" stroke-width="3.2" fill="none" stroke-linecap="round"/>
      <text x="100" y="190" text-anchor="middle" fill="#fff" font-size="13" font-family="sans-serif" font-weight="700" opacity="0.95">${name}</text>
    </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

function defaultAvatar(name, gender) {
  const isFemale = gender === "female";
  return makePortraitSvg(
    (name || "User").trim().split(" ")[0],
    isFemale ? "#831843" : "#1e3a8a",
    isFemale ? "#f43f5e" : "#6366f1",
    isFemale ? "#be185d" : "#3730a3",
    isFemale
  );
}

function seededVector(seed) {
  const vec = [];
  let s = seed;
  for (let i = 0; i < 128; i++) {
    s = (s * 16807) % 2147483647;
    vec.push((s / 2147483647) * 2 - 1);
  }
  return normalizeVector(vec);
}

// ============================================================================
// 1. LOCAL DEMO ADAPTER (Works immediately without any backend setup)
// ============================================================================

function createInitialDemoDb() {
  const today = todayKey();
  const now = new Date().toISOString();

  const users = [
    { id: "u_rafi", name: "রাফি আহমেদ", email: "rafi@lovebook.demo", gender: "male", avatar: makePortraitSvg("Rafi", "#1e293b", "#4f46e5", "#334155", false), allowMatching: true },
    { id: "u_tanvir", name: "তানভীর হাসান", email: "tanvir@lovebook.demo", gender: "male", avatar: makePortraitSvg("Tanvir", "#0f172a", "#0ea5e9", "#1e3a5f", false), allowMatching: true },
    { id: "u_sajid", name: "সাজিদ করিম", email: "sajid@lovebook.demo", gender: "male", avatar: makePortraitSvg("Sajid", "#1f2937", "#10b981", "#065f46", false), allowMatching: true },
    { id: "u_mim", name: "তাসনিম মিম", email: "mim@lovebook.demo", gender: "female", avatar: makePortraitSvg("Mim", "#4c1d95", "#ec4899", "#831843", true), allowMatching: true },
    { id: "u_nusrat", name: "নুসরাত জাহান", email: "nusrat@lovebook.demo", gender: "female", avatar: makePortraitSvg("Nusrat", "#701a75", "#f43f5e", "#9f1239", true), allowMatching: true },
    { id: "u_farhana", name: "ফারহানা ইসলাম", email: "farhana@lovebook.demo", gender: "female", avatar: makePortraitSvg("Farhana", "#312e81", "#a855f7", "#581c87", true), allowMatching: true },
  ];

  const photos = [
    { id: "p_rafi", userId: "u_rafi", gender: "male", imageUrl: users[0].avatar, embedding: seededVector(101), uploadDate: today, createdAt: now },
    { id: "p_tanvir", userId: "u_tanvir", gender: "male", imageUrl: users[1].avatar, embedding: seededVector(202), uploadDate: today, createdAt: now },
    { id: "p_sajid", userId: "u_sajid", gender: "male", imageUrl: users[2].avatar, embedding: seededVector(303), uploadDate: today, createdAt: now },
    { id: "p_mim", userId: "u_mim", gender: "female", imageUrl: users[3].avatar, embedding: seededVector(404), uploadDate: today, createdAt: now },
    { id: "p_nusrat", userId: "u_nusrat", gender: "female", imageUrl: users[4].avatar, embedding: seededVector(505), uploadDate: today, createdAt: now },
    { id: "p_farhana", userId: "u_farhana", gender: "female", imageUrl: users[5].avatar, embedding: seededVector(606), uploadDate: today, createdAt: now },
  ];

  const matches = [
    {
      id: "m_sample_pub",
      userAId: "u_tanvir",
      userBId: "u_nusrat",
      photoAUrl: users[1].avatar,
      photoBUrl: users[4].avatar,
      similarity: 86,
      matchType: "opposite",
      friendStatus: "friends",
      friendRequestedBy: "u_tanvir",
      publicApprovedByA: true,
      publicApprovedByB: true,
      isPublic: true,
      cheers: 14,
      cheeredBy: [],
      createdAt: now,
    },
  ];

  return { currentUserId: null, users, photos, matches, notifications: [] };
}

function loadDemoDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createInitialDemoDb();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const db = JSON.parse(raw);
    const today = todayKey();
    db.photos.forEach((p) => {
      if (p.id.startsWith("p_")) p.uploadDate = today;
    });
    return db;
  } catch {
    const fresh = createInitialDemoDb();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    return fresh;
  }
}

function saveDemoDb(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

const LocalDemoAdapter = {
  isCloud: false,

  async getCurrentUser() {
    const db = loadDemoDb();
    if (!db.currentUserId) return null;
    return db.users.find((u) => u.id === db.currentUserId) || null;
  },

  async getAllUsers() {
    return loadDemoDb().users;
  },

  async signup({ name, email, gender, allowMatching = true }) {
    const db = loadDemoDb();
    const cleanEmail = email.trim().toLowerCase();
    if (db.users.some((u) => u.email === cleanEmail)) {
      throw new Error("এই ইমেইল দিয়ে ইতিমধ্যেই অ্যাকাউন্ট খোলা আছে। লগইন করুন।");
    }
    const user = {
      id: uid("u"),
      name: name.trim(),
      email: cleanEmail,
      gender,
      avatar: defaultAvatar(name, gender),
      allowMatching,
    };
    db.users.push(user);
    db.currentUserId = user.id;
    saveDemoDb(db);
    return user;
  },

  async login({ email }) {
    const db = loadDemoDb();
    const cleanEmail = email.trim().toLowerCase();
    const user = db.users.find((u) => u.email === cleanEmail);
    if (!user) throw new Error("এই ইমেইলে কোনো অ্যাকাউন্ট পাওয়া যায়নি। নতুন অ্যাকাউন্ট খুলুন।");
    db.currentUserId = user.id;
    saveDemoDb(db);
    return user;
  },

  async switchDemoUser(userId) {
    const db = loadDemoDb();
    const user = db.users.find((u) => u.id === userId);
    if (!user) return null;
    db.currentUserId = user.id;
    saveDemoDb(db);
    return user;
  },

  async logout() {
    const db = loadDemoDb();
    db.currentUserId = null;
    saveDemoDb(db);
  },

  async getTodayStats() {
    const db = loadDemoDb();
    const today = todayKey();
    const todays = db.photos.filter((p) => p.uploadDate === today);
    return {
      total: todays.length,
      males: todays.filter((p) => p.gender === "male").length,
      females: todays.filter((p) => p.gender === "female").length,
    };
  },

  async uploadAndFindMatch({ userId, imageDataUrl, embedding, targetGender }) {
    const db = loadDemoDb();
    const me = db.users.find((u) => u.id === userId);
    if (!me) throw new Error("ইউজার লগইন অবস্থায় নেই।");

    const today = todayKey();
    const now = new Date().toISOString();
    me.avatar = imageDataUrl;

    db.photos.push({
      id: uid("photo"),
      userId: me.id,
      gender: me.gender,
      imageUrl: imageDataUrl,
      embedding,
      uploadDate: today,
      createdAt: now,
    });

    const candidates = db.photos.filter((p) => {
      if (p.uploadDate !== today || p.userId === me.id || p.gender !== targetGender) return false;
      const owner = db.users.find((u) => u.id === p.userId);
      return owner && owner.allowMatching !== false;
    });

    if (candidates.length === 0) {
      saveDemoDb(db);
      return { matchId: null, partnerName: null, similarity: null };
    }

    const latestByUser = new Map();
    for (const c of candidates) latestByUser.set(c.userId, c);

    let bestPhoto = null;
    let bestScore = -1;
    for (const photo of latestByUser.values()) {
      const score = computeMatchPercentage(embedding, photo.embedding);
      if (score > bestScore) {
        bestScore = score;
        bestPhoto = photo;
      }
    }

    const partner = db.users.find((u) => u.id === bestPhoto.userId);
    const matchType = me.gender === partner.gender ? "friendship" : "opposite";
    const match = {
      id: uid("match"),
      userAId: me.id,
      userBId: partner.id,
      photoAUrl: imageDataUrl,
      photoBUrl: bestPhoto.imageUrl,
      similarity: bestScore,
      matchType,
      friendStatus: "none",
      friendRequestedBy: null,
      publicApprovedByA: false,
      publicApprovedByB: false,
      isPublic: false,
      cheers: 0,
      cheeredBy: [],
      createdAt: now,
    };
    db.matches.unshift(match);

    const relationText = matchType === "friendship" ? "বন্ধুত্বপূর্ণ ফেস ম্যাচ" : "নতুন প্রাইভেট ফেস ম্যাচ";
    db.notifications.unshift({
      id: uid("notif"),
      userId: partner.id,
      matchId: match.id,
      type: "new_match",
      message: `${me.name}-এর ছবির সাথে আপনার ছবির ${bestScore}% মিল পাওয়া গেছে (${relationText})! এটি শুধু আপনারা দুজনই দেখতে পাচ্ছেন।`,
      read: false,
      createdAt: now,
    });

    saveDemoDb(db);
    return { matchId: match.id, partnerName: partner.name, similarity: bestScore };
  },

  async getMyMatches(userId) {
    const db = loadDemoDb();
    return db.matches
      .filter((m) => m.userAId === userId || m.userBId === userId)
      .map((m) => ({
        ...m,
        userA: db.users.find((u) => u.id === m.userAId),
        userB: db.users.find((u) => u.id === m.userBId),
      }));
  },

  async getPublicFeed() {
    const db = loadDemoDb();
    return db.matches
      .filter((m) => m.isPublic && m.publicApprovedByA && m.publicApprovedByB)
      .map((m) => ({
        ...m,
        userA: db.users.find((u) => u.id === m.userAId),
        userB: db.users.find((u) => u.id === m.userBId),
      }));
  },

  async sendOrAcceptFriend(matchId, actorId) {
    const db = loadDemoDb();
    const match = db.matches.find((m) => m.id === matchId);
    if (!match) return null;

    const actor = db.users.find((u) => u.id === actorId);
    const partnerId = match.userAId === actorId ? match.userBId : match.userAId;
    const now = new Date().toISOString();

    if (match.friendStatus === "none") {
      match.friendStatus = "pending";
      match.friendRequestedBy = actorId;
      db.notifications.unshift({
        id: uid("notif"),
        userId: partnerId,
        matchId: match.id,
        type: "friend_request",
        message: `${actor.name} আপনাকে বন্ধুত্বের (Friend) রিকোয়েস্ট পাঠিয়েছেন (${match.similarity}% ফেস ম্যাচ)।`,
        read: false,
        createdAt: now,
      });
    } else if (match.friendStatus === "pending" && match.friendRequestedBy !== actorId) {
      match.friendStatus = "friends";
      db.notifications.unshift({
        id: uid("notif"),
        userId: partnerId,
        matchId: match.id,
        type: "friend_accepted",
        message: `${actor.name} আপনার বন্ধুত্বের রিকোয়েস্ট গ্রহণ করেছেন! এখন আপনারা বন্ধু।`,
        read: false,
        createdAt: now,
      });
    }
    saveDemoDb(db);
    return { friendStatus: match.friendStatus };
  },

  async approvePublicPost(matchId, actorId) {
    const db = loadDemoDb();
    const match = db.matches.find((m) => m.id === matchId);
    if (!match) return null;

    const actor = db.users.find((u) => u.id === actorId);
    const isA = match.userAId === actorId;
    const partnerId = isA ? match.userBId : match.userAId;
    const now = new Date().toISOString();

    if (isA) match.publicApprovedByA = true;
    else match.publicApprovedByB = true;

    if (match.publicApprovedByA && match.publicApprovedByB) {
      match.isPublic = true;
      db.notifications.unshift({
        id: uid("notif"),
        userId: partnerId,
        matchId: match.id,
        type: "public_live",
        message: `${actor.name} সম্মতি দিয়েছেন! আপনাদের ${match.similarity}% ম্যাচটি এখন পাবলিক ফিডে প্রকাশিত হয়েছে।`,
        read: false,
        createdAt: now,
      });
    } else {
      db.notifications.unshift({
        id: uid("notif"),
        userId: partnerId,
        matchId: match.id,
        type: "public_request",
        message: `${actor.name} আপনাদের ${match.similarity}% প্রাইভেট ম্যাচটি পাবলিক ফিডে শেয়ার করার অনুমতি চেয়েছেন। আপনি রাজি হলে অ্যাপ্রুভ করুন।`,
        read: false,
        createdAt: now,
      });
    }
    saveDemoDb(db);
    return { isPublic: match.isPublic };
  },

  async toggleCheer(matchId, userId) {
    const db = loadDemoDb();
    const match = db.matches.find((m) => m.id === matchId && m.isPublic);
    if (!match) return null;
    match.cheeredBy = match.cheeredBy || [];
    const idx = match.cheeredBy.indexOf(userId);
    if (idx >= 0) {
      match.cheeredBy.splice(idx, 1);
      match.cheers = Math.max(0, (match.cheers || 1) - 1);
    } else {
      match.cheeredBy.push(userId);
      match.cheers = (match.cheers || 0) + 1;
    }
    saveDemoDb(db);
    return match;
  },

  async getNotifications(userId) {
    return loadDemoDb().notifications.filter((n) => n.userId === userId);
  },

  async markAllNotificationsRead(userId) {
    const db = loadDemoDb();
    db.notifications.forEach((n) => {
      if (n.userId === userId) n.read = true;
    });
    saveDemoDb(db);
  },

  subscribeRealtime() {
    return () => {};
  },
};

// ============================================================================
// 2. SUPABASE CLOUD ADAPTER (Real Multi-User Production Mode)
// ============================================================================

function createSupabaseAdapter() {
  const sb = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);

  function mapProfile(row) {
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      gender: row.gender,
      avatar: row.avatar_url || defaultAvatar(row.name, row.gender),
      allowMatching: row.allow_matching,
    };
  }

  function mapMatchRow(row, cheeredSet = new Set()) {
    return {
      id: row.id,
      userAId: row.user_a_id,
      userBId: row.user_b_id,
      photoAUrl: row.photo_a_url,
      photoBUrl: row.photo_b_url,
      similarity: row.similarity,
      matchType: row.match_type,
      friendStatus: row.friend_status,
      friendRequestedBy: row.friend_requested_by,
      publicApprovedByA: row.public_approved_by_a,
      publicApprovedByB: row.public_approved_by_b,
      isPublic: row.is_public,
      cheers: row.cheers || 0,
      cheeredBy: cheeredSet.has(row.id) ? [row._currentUserId] : [],
      createdAt: row.created_at,
      userA: mapProfile(row.userA),
      userB: mapProfile(row.userB),
    };
  }

  async function dataUrlToBlob(dataUrl) {
    const res = await fetch(dataUrl);
    return await res.blob();
  }

  async function ensureProfile(authUser, extra = {}) {
    if (!authUser) return null;
    const { data: existing } = await sb
      .from("profiles")
      .select("*")
      .eq("id", authUser.id)
      .maybeSingle();

    if (existing) return mapProfile(existing);

    const meta = authUser.user_metadata || {};
    const name = (extra.name || meta.name || authUser.email?.split("@")[0] || "Lovebook User").trim();
    const gender = extra.gender === "female" || meta.gender === "female" ? "female" : "male";
    const allowMatching = extra.allowMatching !== false;
    const avatar = defaultAvatar(name, gender);

    const { data: created, error: insertErr } = await sb
      .from("profiles")
      .insert({
        id: authUser.id,
        name,
        email: (authUser.email || extra.email || "").toLowerCase(),
        gender,
        avatar_url: avatar,
        allow_matching: allowMatching,
      })
      .select()
      .maybeSingle();

    if (insertErr) {
      console.warn("Profile insert warning:", insertErr.message);
      // Re-fetch in case a concurrent request inserted it
      const { data: retry } = await sb.from("profiles").select("*").eq("id", authUser.id).maybeSingle();
      if (retry) return mapProfile(retry);
      // Fallback in-memory profile so login never crashes with null
      return {
        id: authUser.id,
        name,
        email: authUser.email || "",
        gender,
        avatar,
        allowMatching,
      };
    }

    return mapProfile(created);
  }

  return {
    isCloud: true,

    async getCurrentUser() {
      const { data: sessionData } = await sb.auth.getSession();
      const authUser = sessionData?.session?.user;
      if (!authUser) return null;
      return await ensureProfile(authUser);
    },

    async getAllUsers() {
      return [];
    },

    async signup({ name, email, password, gender, allowMatching = true }) {
      const cleanEmail = email.trim().toLowerCase();
      const cleanName = name.trim();
      const cleanGender = gender === "female" ? "female" : "male";

      const { data, error } = await sb.auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { name: cleanName, gender: cleanGender } },
      });
      if (error) throw new Error(error.message);

      const authUser = data.user;
      if (!authUser) {
        throw new Error("অ্যাকাউন্ট তৈরি হয়েছে! ইমেইল কনফার্ম করে লগইন করুন।");
      }

      if (!data.session) {
        // Try signing in immediately if signUp returned user without session
        const { data: signInData } = await sb.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInData?.user) {
          return await ensureProfile(signInData.user, {
            name: cleanName,
            email: cleanEmail,
            gender: cleanGender,
            allowMatching,
          });
        }
      }

      return await ensureProfile(authUser, {
        name: cleanName,
        email: cleanEmail,
        gender: cleanGender,
        allowMatching,
      });
    },

    async login({ email, password }) {
      const { data, error } = await sb.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw new Error("ইমেইল বা পাসওয়ার্ড ভুল হয়েছে।");

      return await ensureProfile(data.user);
    },

    async switchDemoUser() {
      return null;
    },

    async logout() {
      await sb.auth.signOut();
    },

    async getTodayStats() {
      const { data, error } = await sb.rpc("get_today_photo_stats");
      if (error || !data) return { total: 0, males: 0, females: 0 };
      return data;
    },

    async uploadAndFindMatch({ userId, imageDataUrl, embedding, targetGender }) {
      const blob = await dataUrlToBlob(imageDataUrl);
      const filePath = `${userId}/${Date.now()}.jpg`;

      const { error: uploadErr } = await sb.storage
        .from("lovebook-photos")
        .upload(filePath, blob, { contentType: "image/jpeg", upsert: false });

      if (uploadErr) throw new Error("ছবি আপলোড করা যায়নি: " + uploadErr.message);

      const { data: pubUrlData } = sb.storage.from("lovebook-photos").getPublicUrl(filePath);
      const imageUrl = pubUrlData.publicUrl;

      // Format 128-dim embedding as pgvector string "[0.1,0.2,...]"
      const vectorLiteral = `[${embedding.map((n) => Number(n).toFixed(6)).join(",")}]`;

      const { data, error: rpcErr } = await sb.rpc("find_and_create_private_match", {
        p_my_image_url: imageUrl,
        p_query_embedding: vectorLiteral,
        p_target_gender: targetGender,
      });

      if (rpcErr) throw new Error("ম্যাচ খুঁজতে সমস্যা হয়েছে: " + rpcErr.message);
      if (!data?.matched) {
        return { matchId: null, partnerName: null, similarity: null };
      }
      return {
        matchId: data.match_id,
        partnerName: data.partner_name,
        similarity: data.similarity,
      };
    },

    async getMyMatches(userId) {
      const { data, error } = await sb
        .from("matches")
        .select(`
          *,
          userA:profiles!matches_user_a_id_fkey(*),
          userB:profiles!matches_user_b_id_fkey(*)
        `)
        .or(`user_a_id.eq.${userId},user_b_id.eq.${userId}`)
        .order("created_at", { ascending: false });

      if (error || !data) return [];
      return data.map((row) => mapMatchRow({ ...row, _currentUserId: userId }));
    },

    async getPublicFeed(userId) {
      const { data, error } = await sb
        .from("matches")
        .select(`
          *,
          userA:profiles!matches_user_a_id_fkey(*),
          userB:profiles!matches_user_b_id_fkey(*)
        `)
        .eq("is_public", true)
        .order("created_at", { ascending: false });

      if (error || !data) return [];

      const { data: cheersRows } = await sb
        .from("match_cheers")
        .select("match_id")
        .eq("user_id", userId);

      const cheeredSet = new Set((cheersRows || []).map((c) => c.match_id));
      return data.map((row) => mapMatchRow({ ...row, _currentUserId: userId }, cheeredSet));
    },

    async sendOrAcceptFriend(matchId) {
      const { data, error } = await sb.rpc("send_or_accept_friend", { p_match_id: matchId });
      if (error) throw new Error(error.message);
      return { friendStatus: data.friend_status };
    },

    async approvePublicPost(matchId) {
      const { data, error } = await sb.rpc("approve_public_match", { p_match_id: matchId });
      if (error) throw new Error(error.message);
      return { isPublic: data.is_public };
    },

    async toggleCheer(matchId) {
      const { data, error } = await sb.rpc("toggle_match_cheer", { p_match_id: matchId });
      if (error) throw new Error(error.message);
      return data;
    },

    async getNotifications(userId) {
      const { data, error } = await sb
        .from("notifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

      if (error || !data) return [];
      return data.map((n) => ({
        id: n.id,
        userId: n.user_id,
        matchId: n.match_id,
        type: n.type,
        message: n.message,
        read: n.is_read,
        createdAt: n.created_at,
      }));
    },

    async markAllNotificationsRead(userId) {
      await sb.from("notifications").update({ is_read: true }).eq("user_id", userId).eq("is_read", false);
    },

    subscribeRealtime(userId, onEvent) {
      const channel = sb
        .channel(`lovebook-user-${userId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
          (payload) => onEvent({ kind: "notification", payload: payload.new })
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "matches" },
          () => onEvent({ kind: "match_update" })
        )
        .subscribe();

      return () => {
        sb.removeChannel(channel);
      };
    },
  };
}

export const Store = isCloudMode() ? createSupabaseAdapter() : LocalDemoAdapter;
