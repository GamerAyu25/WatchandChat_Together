// ============================
// Listen Together Prototype — Firebase + YouTube Sync
// ============================

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();

let currentUser = null;
let roomId = null;
let isHost = false;
let player = null;
let ignoreLocalEvents = false;

// UI elements
const googleSignInBtn = document.getElementById("googleSignIn");
const anonSignInBtn = document.getElementById("anonSignIn");
const signOutBtn = document.getElementById("signOut");
const userDisplay = document.getElementById("userDisplay");
const roomIdInput = document.getElementById("roomIdInput");
const youtubeInput = document.getElementById("youtubeInput");
const createRoomBtn = document.getElementById("createRoom");
const copyRoomBtn = document.getElementById("copyRoom");
const roomStatus = document.getElementById("roomStatus");
const playerSection = document.getElementById("player-section");
const playBtn = document.getElementById("playBtn");
const pauseBtn = document.getElementById("pauseBtn");
const seekBtn = document.getElementById("seekBtn");
const syncInfo = document.getElementById("syncInfo");
const chatSection = document.getElementById("chat-section");
const chatLog = document.getElementById("chatLog");
const chatInput = document.getElementById("chatInput");
const sendChatBtn = document.getElementById("sendChat");

// ============================
// 🔐 AUTH HANDLERS
// ============================

googleSignInBtn.onclick = async () => {
  const provider = new firebase.auth.GoogleAuthProvider();
  try {
    await auth.signInWithPopup(provider);
  } catch (e) {
    alert("Sign-in failed: " + e.message);
  }
};

anonSignInBtn.onclick = () => auth.signInAnonymously();
signOutBtn.onclick = () => auth.signOut();

auth.onAuthStateChanged((u) => {
  currentUser = u;
  if (u) {
    userDisplay.textContent = `Signed in: ${u.displayName || "Anon"} (${u.uid.substring(0, 6)})`;
    googleSignInBtn.style.display = "none";
    anonSignInBtn.style.display = "none";
    signOutBtn.style.display = "inline-block";
  } else {
    userDisplay.textContent = "Not signed in";
    googleSignInBtn.style.display = "";
    anonSignInBtn.style.display = "";
    signOutBtn.style.display = "none";
  }
});

// ============================
// 🏠 CREATE / JOIN ROOM
// ============================

createRoomBtn.onclick = async () => {
  if (!currentUser) return alert("Sign in first");

  let rid = roomIdInput.value.trim();
  const yt = youtubeInput.value.trim();
  if (!rid) {
    rid = Math.random().toString(36).slice(2, 8);
    roomIdInput.value = rid;
  }

  roomId = rid;
  roomStatus.textContent = `Room: ${roomId}`;
  playerSection.style.display = "";
  chatSection.style.display = "";
  copyRoomBtn.style.display = "inline-block";

  const roomRef = db.ref("rooms/" + roomId);
  const snap = await roomRef.once("value");

  if (!snap.exists()) {
    isHost = true;
    const videoId = extractYouTubeId(yt) || "";
    await roomRef.set({
      state: {
        videoId,
        playing: false,
        time: 0,
        updatedAt: firebase.database.ServerValue.TIMESTAMP,
        host: currentUser.uid,
      },
    });
  } else {
    isHost = false;
  }

  subscribeRoom(roomId);
  listenToChat(roomId); // enable chat
};

copyRoomBtn.onclick = () => {
  if (!roomId) return;
  const url = `${location.origin}${location.pathname}?room=${roomId}`;
  navigator.clipboard?.writeText(url).then(() => {
    copyRoomBtn.textContent = "Copied!";
    setTimeout(() => (copyRoomBtn.textContent = "Copy Room Link"), 1200);
  });
};

// Read room from query
(function prefillFromQuery() {
  const params = new URLSearchParams(location.search);
  const r = params.get("room");
  if (r) roomIdInput.value = r;
})();

// ============================
// 🎬 YOUTUBE PLAYER SYNC
// ============================

function extractYouTubeId(input) {
  if (!input) return "";
  const urlMatch = input.match(/[?&]v=([^&]+)/);
  if (urlMatch) return urlMatch[1];
  const shortMatch = input.match(/youtu\.be\/([^?&]+)/);
  if (shortMatch) return shortMatch[1];
  if (/^[a-zA-Z0-9_-]{6,}$/.test(input)) return input;
  return "";
}

function subscribeRoom(rid) {
  const stateRef = db.ref(`rooms/${rid}/state`);
  stateRef.off(); // clear old listeners

  if (!window.YT) {
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(tag);
    window.onYouTubeIframeAPIReady = () => {
      console.log("✅ YouTube IFrame API is ready");
      stateRef.on("value", (s) => handleStateUpdate(s.val()));
    };
  } else {
    stateRef.on("value", (s) => handleStateUpdate(s.val()));
  }
}

function handleStateUpdate(state) {
  if (!state) return;
  if (!player) {
    createPlayer(state.videoId);
  } else if (state.videoId && state.videoId !== player.getVideoData().video_id) {
    ignoreLocalEvents = true;
    player.loadVideoById(state.videoId, state.time || 0);
    ignoreLocalEvents = false;
  }

  if (player) {
    const serverTs = state.updatedAt || Date.now();
    const clientNow = Date.now();
    const elapsed = Math.max(0, (clientNow - serverTs) / 1000);
    const targetTime = (state.time || 0) + (state.playing ? elapsed : 0);

    const current = player.getCurrentTime ? player.getCurrentTime() : 0;
    const drift = Math.abs(current - targetTime);
    if (drift > 1.0) {
      ignoreLocalEvents = true;
      player.seekTo(targetTime, true);
      ignoreLocalEvents = false;
    }

    const pState = player.getPlayerState();
    if (state.playing && pState !== 1) {
      player.playVideo();
    } else if (!state.playing && pState === 1) {
      player.pauseVideo();
    }

    syncInfo.textContent = `sync: ${state.playing ? "playing" : "paused"} @${targetTime.toFixed(1)}`;
  }
}

function createPlayer(videoId) {
  console.log("🎬 Creating player with ID:", videoId);
  player = new YT.Player("player", {
    height: "360",
    width: "640",
    videoId: videoId || "dQw4w9WgXcQ",  // 👈 fallback demo video
    playerVars: { playsinline: 1 },
    events: {
      onReady: onPlayerReady,
      onStateChange: onPlayerStateChange,
    },
  });
}


function onPlayerReady() {
  playBtn.onclick = () => performLocalAction("play");
  pauseBtn.onclick = () => performLocalAction("pause");
  seekBtn.onclick = () => performLocalAction("seek", 10);
}

function onPlayerStateChange(e) {
  if (ignoreLocalEvents) return;
  if (!isHost || !roomId) return;

  const stateRef = db.ref(`rooms/${roomId}/state`);
  const time = player.getCurrentTime ? player.getCurrentTime() : 0;
  const playing = e.data === YT.PlayerState.PLAYING;

  stateRef.update({
    time,
    playing,
    updatedAt: firebase.database.ServerValue.TIMESTAMP,
    host: currentUser.uid,
  });
}

function performLocalAction(action, amount = 0) {
  if (!player) return;
  if (action === "play") player.playVideo();
  if (action === "pause") player.pauseVideo();
  if (action === "seek") {
    const t = Math.max(0, player.getCurrentTime() + amount);
    player.seekTo(t, true);
    if (isHost && roomId) {
      db.ref(`rooms/${roomId}/state`).update({
        time: t,
        updatedAt: firebase.database.ServerValue.TIMESTAMP,
      });
    }
  }
}

// ============================
// 💬 CHAT FUNCTIONALITY
// ============================

function listenToChat(rid) {
  const chatRef = db.ref(`rooms/${rid}/chat`);
  chatRef.off();
  chatLog.innerHTML = "";

  chatRef.limitToLast(50).on("child_added", (snap) => appendChat(snap.val()));
}

function sendMessage() {
  if (!roomId || !currentUser) return alert("Join a room and sign in first!");
  const text = chatInput.value.trim();
  if (!text) return;
  db.ref(`rooms/${roomId}/chat`).push({
    uid: currentUser.uid,
    name: currentUser.displayName || "Anon-" + currentUser.uid.slice(0, 5),
    text,
    ts: Date.now(),
  });
  chatInput.value = "";
}

function appendChat(msg) {
  const el = document.createElement("div");
  el.className = "chat-line";
  const time = new Date(msg.ts || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  el.innerHTML = `<strong>${msg.name}</strong> <span class="muted">[${time}]</span>: ${msg.text}`;
  chatLog.appendChild(el);
  chatLog.scrollTop = chatLog.scrollHeight;
}

sendChatBtn.onclick = sendMessage;
chatInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") sendMessage();
});

// ============================
// 🔍 YOUTUBE SEARCH FEATURE
// ============================

const YT_API_KEY = "YOUR_YOUTUBE_API_KEY_HERE";

async function searchYouTube(query) {
  if (!query.trim()) return;
  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=10&q=${encodeURIComponent(
      query
    )}&key=${YT_API_KEY}`
  );
  const data = await res.json();
  displayResults(data.items);
}

function displayResults(videos) {
  const container = document.getElementById("results");
  if (!container) return;
  container.innerHTML = "";

  videos.forEach((video) => {
    const vidId = video.id.videoId;
    const title = video.snippet.title;
    const thumb = video.snippet.thumbnails.medium.url;

    const div = document.createElement("div");
    div.className = "video-item";
    div.innerHTML = `<img src="${thumb}" alt="${title}" /><p>${title}</p>`;
    div.onclick = () => updateRoomVideo(vidId);
    container.appendChild(div);
  });
}

function updateRoomVideo(vidId) {
  if (!roomId) return;
  if (isHost) {
    db.ref(`rooms/${roomId}/state`).update({
      videoId: vidId,
      time: 0,
      playing: true,
      updatedAt: firebase.database.ServerValue.TIMESTAMP,
    });

    if (player && player.loadVideoById) {
      player.loadVideoById(vidId);
      player.playVideo();
    }
  } else {
    alert("Only the host can change videos.");
  }
}

document.getElementById("searchBtn")?.addEventListener("click", () => {
  const query = document.getElementById("searchInput").value;
  searchYouTube(query);
});

document.getElementById("searchInput")?.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    const query = document.getElementById("searchInput").value;
    searchYouTube(query);
  }
});
