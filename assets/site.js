const playlists = { day: window.tracks || [], night: window.nightTracks || [] };
let mode = playlists.day.length ? "day" : "night";
let tracks = playlists[mode];
const saved = { day: { queue: [], current: -1, time: 0 }, night: { queue: [], current: -1, time: 0 } };

const player = document.querySelector(".player");
const title = player.querySelector(".title");
const toggle = player.querySelector(".toggle");
const skip = player.querySelector(".skip");
const pauseIcon = toggle.querySelector(".pause");
const playIcon = toggle.querySelector(".play");
const volumeControl = player.querySelector(".volume");
const volumeValue = volumeControl.querySelector(".value");

const audio = new Audio();
audio.preload = "auto";

let volume = 50;
let queue = [];
let current = -1;
let failures = 0;

function applyVolume() {
  volumeValue.textContent = volume;
  volumeControl.setAttribute("aria-valuenow", volume);
  volumeControl.classList.toggle("at-min", volume === 0);
  volumeControl.classList.toggle("at-max", volume === 100);
  audio.volume = volume / 100 * 0.6;
}

function setVolume(value) {
  volume = Math.max(0, Math.min(100, Math.round(value)));
  applyVolume();
}

function shuffle() {
  queue = tracks.map((_, i) => i);
  for (let i = queue.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  if (queue.length > 1 && queue[0] === current) queue.push(queue.shift());
}

let wantPlaying = false;

function play() {
  wantPlaying = true;
  audio.play().catch(() => {});
}

function loadTrack(index, time, autoplay) {
  current = index;
  audio.src = tracks[current].src;
  title.textContent = tracks[current].title;
  if (time > 0) {
    const src = audio.src;
    audio.addEventListener("loadedmetadata", () => {
      if (audio.src === src) audio.currentTime = time;
    }, { once: true });
  }
  if (autoplay) play();
}

function nextTrack(autoplay = true) {
  if (!queue.length) shuffle();
  loadTrack(queue.shift(), 0, autoplay);
}

function setNight(night) {
  document.documentElement.classList.toggle("night", night);
  const next = night ? "night" : "day";
  if (!playlists[next].length || next === mode) return;
  saved[mode] = { queue, current, time: audio.currentTime };
  mode = next;
  tracks = playlists[mode];
  const resume = saved[mode];
  queue = resume.queue;
  failures = 0;
  if (resume.current >= 0) loadTrack(resume.current, resume.time, wantPlaying);
  else nextTrack(wantPlaying);
}

function showPlaying(playing) {
  pauseIcon.toggleAttribute("hidden", !playing);
  playIcon.toggleAttribute("hidden", playing);
  toggle.setAttribute("aria-label", playing ? "pause" : "play");
}

audio.addEventListener("play", () => showPlaying(true));
audio.addEventListener("pause", () => showPlaying(false));
audio.addEventListener("playing", () => { failures = 0; });
audio.addEventListener("ended", () => nextTrack());
audio.addEventListener("error", () => {
  if (++failures < tracks.length) nextTrack(wantPlaying);
});

toggle.addEventListener("click", () => {
  if (audio.paused) play();
  else {
    wantPlaying = false;
    audio.pause();
  }
});

skip.addEventListener("click", () => {
  nextTrack();
});

volumeControl.addEventListener("pointerdown", (e) => {
  const startY = e.clientY;
  const startVolume = volume;
  volumeControl.setPointerCapture(e.pointerId);
  const move = (e) => setVolume(startVolume + (startY - e.clientY) / 2);
  const end = () => {
    volumeControl.removeEventListener("pointermove", move);
    volumeControl.removeEventListener("pointerup", end);
    volumeControl.removeEventListener("pointercancel", end);
  };
  volumeControl.addEventListener("pointermove", move);
  volumeControl.addEventListener("pointerup", end);
  volumeControl.addEventListener("pointercancel", end);
});

volumeControl.addEventListener("wheel", (e) => {
  e.preventDefault();
  setVolume(volume - Math.sign(e.deltaY) * 5);
}, { passive: false });

volumeControl.addEventListener("keydown", (e) => {
  const step = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key];
  if (step) {
    e.preventDefault();
    setVolume(volume + step);
  }
});

if (playlists.day.length || playlists.night.length) {
  player.hidden = false;
  applyVolume();
  showPlaying(false);
  nextTrack(false);
}

const preloaded = new Map();
let closeImage = () => {};
let stepImage = () => {};

const phone = window.matchMedia("(max-width: 700px)");

const ios = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const iosSafari = ios && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
const iosStatusBar = 50;
const navigationBar = 18;

function liftLightbox() {
  const lightbox = document.querySelector(".lightbox");
  if (!lightbox) return;
  const browserChrome = Math.max(0, screen.height - window.innerHeight);
  const above = iosSafari ? Math.min(iosStatusBar, browserChrome) : Math.max(0, browserChrome - navigationBar);
  const below = browserChrome - above;
  const limit = window.innerHeight * 0.14;
  const lift = phone.matches ? Math.max(-limit, Math.min(limit, (above - below) / 2)) : 0;
  lightbox.style.setProperty("--lift", `${lift}px`);
}

window.addEventListener("resize", liftLightbox);

function preload(tile) {
  const full = new URL(tile.dataset.full, location.href).href;
  if (!preloaded.has(full)) {
    const loader = new Image();
    loader.src = full;
    preloaded.set(full, loader.decode().then(() => true, () => false));
  }
  return { full, ready: preloaded.get(full) };
}

function whenIdle() {
  return new Promise((resolve) => (window.requestIdleCallback || setTimeout)(resolve));
}

async function preloadBoard(board) {
  if (document.readyState !== "complete") {
    await new Promise((resolve) => window.addEventListener("load", resolve, { once: true }));
  }
  for (const tile of board.querySelectorAll(".tile")) {
    if (!board.isConnected) return;
    await whenIdle();
    await preload(tile).ready;
  }
}

let boardLayout = null;

function tileRatio(tile) {
  const img = tile.querySelector("img");
  const width = Number(img.getAttribute("width"));
  const height = Number(img.getAttribute("height"));
  return width && height ? width / height : 1.5;
}

function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function fillRows(order, rowCount, rowHeight, gap) {
  const rows = Array.from({ length: rowCount }, () => ({ tiles: [], edges: [], end: 0 }));
  for (const tile of order) {
    const row = rows.reduce((a, b) => (b.end < a.end ? b : a));
    const edge = row.end + tileRatio(tile) * rowHeight;
    row.tiles.push(tile);
    row.edges.push(edge);
    row.end = edge + gap;
  }
  return rows;
}

function scoreRows(rows, minOffset) {
  let near = 0;
  for (let a = 0; a < rows.length; a++) {
    for (let b = a + 1; b < rows.length; b++) {
      const lastA = rows[a].edges.length - 1;
      const lastB = rows[b].edges.length - 1;
      rows[a].edges.forEach((x, i) => rows[b].edges.forEach((y, j) => {
        if (i === lastA && j === lastB) return;
        if (Math.abs(x - y) < minOffset) near++;
      }));
    }
  }
  const ends = rows.map((r) => r.edges[r.edges.length - 1] || 0);
  return near * 1e6 + Math.max(...ends) - Math.min(...ends);
}

function arrangeBoard(tiles, rowCount, rowHeight, gap) {
  const minOffset = rowHeight * 0.25;
  let best = null;
  let bestScore = Infinity;
  for (let attempt = 0; attempt < 3000 && bestScore >= 1e6; attempt++) {
    const rows = fillRows(shuffled(tiles), rowCount, rowHeight, gap);
    const score = scoreRows(rows, minOffset);
    if (score < bestScore) {
      best = rows;
      bestScore = score;
    }
  }
  for (let attempt = 0; attempt < 300; attempt++) {
    const rows = fillRows(shuffled(tiles), rowCount, rowHeight, gap);
    const score = scoreRows(rows, minOffset);
    if (score < bestScore) {
      best = rows;
      bestScore = score;
    }
  }
  return best.map((r) => r.tiles);
}

function shuffleBoard(board) {
  const rows = [...board.querySelectorAll(".board-row")];
  const tiles = [...board.querySelectorAll(".tile")];
  const byKey = new Map(tiles.map((tile) => [tile.dataset.full, tile]));
  let layout = boardLayout && boardLayout.map((keys) => keys.map((key) => byKey.get(key)).filter(Boolean));
  if (!layout || layout.flat().length !== tiles.length) {
    const rowHeight = rows[0].getBoundingClientRect().height || 240;
    const gap = parseFloat(getComputedStyle(rows[0]).columnGap) || 10;
    layout = arrangeBoard(tiles, rows.length, rowHeight, gap);
    boardLayout = layout.map((row) => row.map((tile) => tile.dataset.full));
  }
  layout.forEach((rowTiles, i) => rowTiles.forEach((tile) => rows[i].appendChild(tile)));
}

function initArchive() {
  const board = document.querySelector(".board");
  if (!board) return;
  shuffleBoard(board);
  preloadBoard(board);
  const shade = document.querySelector(".shade");
  const lightbox = document.querySelector(".lightbox");
  const figure = lightbox.querySelector("figure");
  const lightboxCaption = lightbox.querySelector("figcaption");
  let opening = 0;

  let currentTile = null;

  const orderedTiles = () => [...board.querySelectorAll(".tile")]
    .map((tile) => ({ tile, box: tile.getBoundingClientRect() }))
    .sort((a, b) => a.box.left - b.box.left || a.box.top - b.box.top)
    .map(({ tile }) => tile);

  const neighbour = (tile, direction) => {
    const tiles = orderedTiles();
    const index = tiles.indexOf(tile);
    return tiles[(index + direction + tiles.length) % tiles.length];
  };

  const openImage = (tile) => {
    currentTile = tile;
    preload(neighbour(tile, 1));
    preload(neighbour(tile, -1));
    const img = tile.querySelector("img");
    const caption = tile.querySelector("figcaption");
    const { full, ready } = preload(tile);
    const id = ++opening;
    figure.style.visibility = "hidden";
    ready.then(async (ok) => {
      if (id !== opening) return;
      const fresh = new Image();
      fresh.alt = img.alt;
      fresh.src = ok ? full : img.src;
      await fresh.decode().catch(() => {});
      if (id !== opening) return;
      figure.querySelector("img").replaceWith(fresh);
      figure.style.visibility = "";
    });
    lightboxCaption.textContent = caption ? caption.textContent : "";
    lightboxCaption.hidden = !caption;
    shade.hidden = false;
    liftLightbox();
    lightbox.hidden = false;
  };

  stepImage = (direction) => {
    if (!lightbox.hidden && currentTile) openImage(neighbour(currentTile, direction));
  };

  lightbox.querySelector(".prev").addEventListener("click", (e) => {
    e.stopPropagation();
    stepImage(-1);
  });

  lightbox.querySelector(".next").addEventListener("click", (e) => {
    e.stopPropagation();
    stepImage(1);
  });

  let touchX = null;
  lightbox.addEventListener("touchstart", (e) => {
    touchX = e.touches.length === 1 ? e.touches[0].clientX : null;
  }, { passive: true });
  lightbox.addEventListener("touchend", (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) > 50) {
      e.preventDefault();
      stepImage(dx < 0 ? 1 : -1);
    }
  });

  closeImage = () => {
    opening++;
    shade.hidden = true;
    lightbox.hidden = true;
  };

  board.addEventListener("pointerover", (e) => {
    const tile = e.target.closest(".tile");
    if (tile) preload(tile);
  });

  board.addEventListener("focusin", (e) => {
    const tile = e.target.closest(".tile");
    if (tile) preload(tile);
  });

  board.addEventListener("click", (e) => {
    const tile = e.target.closest(".tile");
    if (tile) openImage(tile);
  });

  board.addEventListener("keydown", (e) => {
    const tile = e.target.closest(".tile");
    if (tile && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      openImage(tile);
    }
  });

  lightbox.addEventListener("click", (e) => {
    if (e.target.tagName === "IMG") window.getSelection().removeAllRanges();
    else closeImage();
  });

  board.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      board.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  }, { passive: false });
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeImage();
  if (e.key === "ArrowLeft") stepImage(-1);
  if (e.key === "ArrowRight") stepImage(1);
});

let navigation = 0;

async function navigate(href, push) {
  const id = ++navigation;
  try {
    const response = await fetch(href);
    if (!response.ok) throw new Error(response.status);
    const doc = new DOMParser().parseFromString(await response.text(), "text/html");
    const next = doc.getElementById("page");
    if (!next) throw new Error("no page");
    if (id !== navigation) return;
    if (push) history.pushState(null, "", href);
    closeImage = () => {};
    stepImage = () => {};
    document.getElementById("page").replaceWith(document.adoptNode(next));
    document.title = doc.title;
    document.body.className = doc.body.className;
    window.scrollTo(0, 0);
    initArchive();
  } catch {
    location.href = href;
  }
}

document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (e.target.closest("[data-night-toggle]")) {
    e.preventDefault();
    setNight(!document.documentElement.classList.contains("night"));
    return;
  }
  const link = e.target.closest("a[href]");
  if (!link || link.target || link.hasAttribute("download")) return;
  const url = new URL(link.href);
  if (url.origin !== location.origin || url.hash) return;
  e.preventDefault();
  navigate(url.href, true);
});

window.addEventListener("popstate", () => navigate(location.href, false));

initArchive();
