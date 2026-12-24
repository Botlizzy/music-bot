const audio = document.getElementById("audio");
const tracksEl = document.getElementById("tracks");
const searchEl = document.getElementById("search");
const filtersEl = document.getElementById("filters");
let library = [], visible = [], currentIndex = -1, activeGenre = "";
const fmt = s => { if (!Number.isFinite(s) || s < 0) return "0:00"; return Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0"); };
document.getElementById("year").textContent = new Date().getFullYear();
async function loadTracks() {
  try {
    const response = await fetch("/api/tracks");
    if (!response.ok) throw new Error("Could not reach the music library");
    const data = await response.json();
    library = data.tracks || [];
    document.getElementById("track-count").textContent = library.length;
    filterTracks();
  } catch (e) {
    tracksEl.innerHTML = '<div class="empty-state"><p>Music library is warming up.</p><small>Check the server setup and try again.</small></div>';
  }
}
function filterTracks() {
  const q = searchEl.value.toLowerCase().trim();
  visible = library.filter(t => (!activeGenre || (t.genre || "").toLowerCase() === activeGenre.toLowerCase()) && (!q || [t.title,t.artist,t.genre].join(" ").toLowerCase().includes(q)));
  renderTracks();
}
function renderTracks() {
  if (!visible.length) {
    tracksEl.innerHTML = '<div class="empty-state"><p>No tracks found yet.</p><small>Upload audio to your connected Telegram channel or change your search.</small></div>';
    return;
  }
  tracksEl.innerHTML = visible.map((t,i) => `<div class="track-row"><div class="track-info"><div class="track-art">♫</div><div><b>${escapeHtml(t.title)}</b><small>${escapeHtml(t.artist || "Unknown artist")}</small></div></div><span class="genre-chip">${escapeHtml(t.genre || "Naija")}</span><span class="track-duration">${fmt(t.duration)}</span><button class="row-play" data-index="${i}" aria-label="Play ${escapeHtml(t.title)}">▶</button></div>`).join("");
  tracksEl.querySelectorAll(".row-play").forEach(btn => btn.addEventListener("click", () => playTrack(Number(btn.dataset.index))));
}
function escapeHtml(value) { return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function playTrack(index) {
  if (!visible[index]) return;
  currentIndex = index;
  const t = visible[index];
  audio.src = "/api/stream/" + encodeURIComponent(t.fileId);
  document.getElementById("now-title").textContent = t.title;
  document.getElementById("now-artist").textContent = t.artist || "NaijaBeats";
  audio.play().then(() => setPlayIcon(true)).catch(() => setPlayIcon(false));
}
function setPlayIcon(playing) { document.getElementById("toggle").textContent = playing ? "Ⅱ" : "▶"; document.getElementById("toggle").setAttribute("aria-label",playing?"Pause":"Play"); }
document.getElementById("toggle").addEventListener("click", () => { if (!audio.src) return playTrack(0); if (audio.paused) audio.play(); else audio.pause(); });
document.getElementById("next").addEventListener("click", () => playTrack((currentIndex+1+visible.length)%visible.length));
document.getElementById("prev").addEventListener("click", () => playTrack((currentIndex-1+visible.length)%visible.length));
audio.addEventListener("play", () => setPlayIcon(true));
audio.addEventListener("pause", () => setPlayIcon(false));
audio.addEventListener("ended", () => { if (visible.length) playTrack((currentIndex+1)%visible.length); });
audio.addEventListener("timeupdate", () => { document.getElementById("current-time").textContent=fmt(audio.currentTime); document.getElementById("seek").value=audio.duration?audio.currentTime/audio.duration*100:0; });
audio.addEventListener("loadedmetadata", () => document.getElementById("duration").textContent=fmt(audio.duration));
document.getElementById("seek").addEventListener("input", e => { if(audio.duration) audio.currentTime=audio.duration*Number(e.target.value)/100; });
document.getElementById("volume").addEventListener("input", e => audio.volume=Number(e.target.value));
searchEl.addEventListener("input", filterTracks);
filtersEl.querySelectorAll(".filter").forEach(btn => btn.addEventListener("click", () => { filtersEl.querySelectorAll(".filter").forEach(b=>b.classList.remove("active"));btn.classList.add("active");activeGenre=btn.dataset.genre;filterTracks(); }));
loadTracks();
