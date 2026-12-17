document.addEventListener("DOMContentLoaded", function () {
  // Zet hier je eigen gedeelde JSON-URL (bijv. van jsonblob.com: "https://jsonblob.com/api/jsonBlob/<JOUW_ID>")
  const SHARED_JSON_URL = "https://jsonblob.com/01a21823-6b27-7e33-a245-27685c90d656";

  // 1. Menu & Drawer
  const menuToggle = document.getElementById("menu-toggle");
  const navDrawer = document.getElementById("nav-drawer");
  const closeDrawer = document.getElementById("close-drawer");
  const drawerOverlay = document.getElementById("drawer-overlay");

  function setMenuOpen(isOpen) {
    if (navDrawer) navDrawer.classList.toggle("open", isOpen);
    if (drawerOverlay) drawerOverlay.classList.toggle("open", isOpen);
  }

  if (menuToggle) {
    menuToggle.addEventListener("click", function (e) {
      e.stopPropagation();
      const currentlyOpen = navDrawer && navDrawer.classList.contains("open");
      setMenuOpen(!currentlyOpen);
    });
  }

  if (closeDrawer) {
    closeDrawer.addEventListener("click", function (e) {
      e.stopPropagation();
      setMenuOpen(false);
    });
  }

  if (drawerOverlay) {
    drawerOverlay.addEventListener("click", function () {
      setMenuOpen(false);
    });
  }

  const isMobileView = () => window.innerWidth < 900;

  function enableSwipe(element, onSwipeLeft, onSwipeRight) {
    if (!element) return;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    element.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
    }, { passive: true });

    element.addEventListener("touchend", function (e) {
      if (!tracking) return;
      tracking = false;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) onSwipeLeft();
        else onSwipeRight();
      }
    }, { passive: true });
  }

  // 2. Klik-geluid, stapsgewijze tekst-onthulling & betekenislaag
  let activeSoundTimer = null;
  let activeAudioCtx = null;

  function stopClickAudio() {
    if (activeSoundTimer) {
      clearInterval(activeSoundTimer);
      activeSoundTimer = null;
    }
    if (activeAudioCtx && typeof activeAudioCtx.close === "function") {
      activeAudioCtx.close().catch(function () {});
      activeAudioCtx = null;
    }
  }

  function playObservationMeaning(obs, container, textTarget, cardTextTarget) {
    stopClickAudio();
    if (!obs || !container) return;

    if (textTarget) textTarget.textContent = "";
    if (cardTextTarget) cardTextTarget.textContent = "";

    let statusBar = container.querySelector(".click-status-bar");
    if (!statusBar) {
      statusBar = document.createElement("div");
      statusBar.className = "click-status-bar";
      if (textTarget && textTarget.parentNode) {
        textTarget.parentNode.insertBefore(statusBar, textTarget.nextSibling);
      } else {
        container.appendChild(statusBar);
      }
    }
    statusBar.style.width = "0%";

    let meaningBox = container.querySelector(".click-meaning-layer");
    if (!meaningBox) {
      meaningBox = document.createElement("div");
      meaningBox.className = "click-meaning-layer";
      if (statusBar && statusBar.parentNode) {
        statusBar.parentNode.insertBefore(meaningBox, statusBar.nextSibling);
      } else {
        container.appendChild(meaningBox);
      }
    }
    meaningBox.textContent = "";

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      try {
        activeAudioCtx = new AudioContextClass();
      } catch (_) {
        activeAudioCtx = null;
      }
    }

    const obsText = obs.text || "";
    const words = obsText.split(/\s+/).filter(Boolean);
    const meaningParts = [
      `${obs.day} · ${obs.time} — `,
      "straatgeluid & spoor: ",
      obsText.toLowerCase()
    ];

    const totalSteps = Math.max(words.length, meaningParts.length, 1);
    let step = 0;

    function emitTone(freq, type) {
      if (!activeAudioCtx) return;
      try {
        const osc = activeAudioCtx.createOscillator();
        const gain = activeAudioCtx.createGain();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(freq, activeAudioCtx.currentTime);
        gain.gain.setValueAtTime(0.035, activeAudioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, activeAudioCtx.currentTime + 0.24);
        osc.connect(gain);
        gain.connect(activeAudioCtx.destination);
        osc.start();
        osc.stop(activeAudioCtx.currentTime + 0.25);
      } catch (_) {}
    }

    activeSoundTimer = setInterval(function () {
      if (step < totalSteps) {
        if (step < words.length) {
          const nextChunk = (step > 0 ? " " : "") + words[step];
          if (textTarget) textTarget.textContent += nextChunk;
          if (cardTextTarget) cardTextTarget.textContent += nextChunk;
        }
        if (step < meaningParts.length) {
          meaningBox.textContent += meaningParts[step];
        }

        const progress = Math.min(100, Math.round(((step + 1) / totalSteps) * 100));
        statusBar.style.width = progress + "%";

        emitTone(185 + step * 55, step % 2 === 0 ? "sine" : "triangle");
        step++;
      } else {
        statusBar.style.width = "100%";
        stopClickAudio();
      }
    }, 320);
  }

  // 3. Typography Log + gedeelde online JSON (zonder token)
  const typoContainer = document.getElementById("typography-container");

  if (typoContainer) {
    const STORAGE_KEY = "street_observations_v4";
    const MODIFIED_KEY = "street_observations_modified_v4";

    let dataDoc = {
      observations: [
        { day: "MON 5 OCT", time: "2AM", text: "MAN STANDING STILL IN THE RAIN WITHOUT UMBRELLA" },
        { day: "TUE 6 OCT", time: "11PM", text: "NEON SIGN FLICKERING ABOVE EMPTY TRAM STOP" }
      ],
      photos: []
    };

    let observations = dataDoc.observations.slice();
    const hasLocalModifications = localStorage.getItem(MODIFIED_KEY) === "1";

    if (hasLocalModifications) {
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (Array.isArray(saved)) {
          observations = saved;
          dataDoc.observations = saved;
        }
      } catch (_) {}
    }

    let currentObsIndex = 0;
    let selectedLogIndex = null;

    const swipeBar = document.createElement("div");
    swipeBar.className = "mobile-swipe-bar";
    swipeBar.innerHTML = `
      <button type="button" class="btn" id="obs-prev-btn">← VORIGE</button>
      <span class="swipe-counter" id="obs-swipe-counter">1 / 1</span>
      <button type="button" class="btn" id="obs-next-btn">VOLGENDE →</button>
    `;
    document.body.appendChild(swipeBar);

    const obsPrevBtn = document.getElementById("obs-prev-btn");
    const obsNextBtn = document.getElementById("obs-next-btn");
    const obsSwipeCounter = document.getElementById("obs-swipe-counter");

    function stepObservation(delta) {
      if (!observations.length) return;
      currentObsIndex = (currentObsIndex + delta + observations.length) % observations.length;
      renderObservations();
    }

    if (obsPrevBtn) obsPrevBtn.addEventListener("click", function () { stepObservation(-1); });
    if (obsNextBtn) obsNextBtn.addEventListener("click", function () { stepObservation(1); });
    enableSwipe(
      typoContainer,
      function () { stepObservation(1); },
      function () { stepObservation(-1); }
    );

    function formatDateString(dateStr) {
      const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
      const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
      const [year, month, day] = dateStr.split("-").map(Number);
      const dateObj = new Date(year, month - 1, day);
      return `${days[dateObj.getDay()]} ${day} ${months[dateObj.getMonth()]}`;
    }

    function formatTimeString(timeStr) {
      let [hours, minutes] = timeStr.split(":").map(Number);
      const period = hours >= 12 ? "PM" : "AM";
      hours = hours % 12 || 12;
      if (minutes === 0) return `${hours}${period}`;
      const paddedMinutes = minutes < 10 ? `0${minutes}` : minutes;
      return `${hours}:${paddedMinutes}${period}`;
    }

    function persistLocalObservations() {
      dataDoc.observations = observations.slice();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(observations));
      localStorage.setItem(MODIFIED_KEY, "1");
    }

    function extractObservations(raw) {
      if (Array.isArray(raw)) return raw;
      if (raw && Array.isArray(raw.observations)) return raw.observations;
      return null;
    }

    async function syncToSharedJson() {
      if (!SHARED_JSON_URL) return false;
      dataDoc.observations = observations.slice();
      const res = await fetch(SHARED_JSON_URL, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify(dataDoc)
      });
      if (!res.ok) {
        throw new Error("Kon gedeelde JSON niet bijwerken");
      }
      return true;
    }

    async function loadSharedOrInitialObservations() {
      if (SHARED_JSON_URL) {
        try {
          const res = await fetch(SHARED_JSON_URL + (SHARED_JSON_URL.includes("?") ? "&" : "?") + "t=" + Date.now(), {
            cache: "no-store",
            headers: { "Accept": "application/json" }
          });
          if (res.ok) {
            const remoteData = await res.json();
            if (remoteData && typeof remoteData === "object" && !Array.isArray(remoteData)) {
              dataDoc = Object.assign({ observations: [], photos: [] }, remoteData);
            }
            const remoteList = extractObservations(remoteData);
            if (Array.isArray(remoteList)) {
              observations = remoteList;
              localStorage.setItem(STORAGE_KEY, JSON.stringify(observations));
              localStorage.setItem(MODIFIED_KEY, "1");
              currentObsIndex = 0;
              renderObservations();
              return;
            }
          }
        } catch (_) {
          // Valt terug op lokale of repo-data
        }
      }

      if (hasLocalModifications) return;

      try {
        const res = await fetch("./data.json?t=" + Date.now(), { cache: "no-store" });
        if (!res.ok) return;
        const localRepoData = await res.json();
        if (localRepoData && typeof localRepoData === "object" && !Array.isArray(localRepoData)) {
          dataDoc = Object.assign({ observations: [], photos: [] }, localRepoData);
        }
        const repoList = extractObservations(localRepoData);
        if (Array.isArray(repoList) && repoList.length > 0) {
          observations = repoList;
          currentObsIndex = 0;
          renderObservations();
        }
      } catch (_) {}
    }

    const detailModal = document.getElementById("detail-modal");
    const detailMeta = document.getElementById("detail-meta");
    const detailText = document.getElementById("detail-text");
    const closeDetailModalBtn = document.getElementById("close-detail-modal");
    const deleteLogBtn = document.getElementById("delete-log-btn");

    function openDetailModal(index, cardTextEl) {
      selectedLogIndex = index;
      const obs = observations[index];
      if (!obs || !detailModal) return;

      if (detailMeta) detailMeta.textContent = `${obs.day} — ${obs.time}`;
      if (detailText) detailText.textContent = "";
      detailModal.classList.remove("hidden");

      const card = detailModal.querySelector(".modal-card") || detailModal;
      playObservationMeaning(obs, card, detailText, cardTextEl || null);
    }

    if (closeDetailModalBtn) {
      closeDetailModalBtn.addEventListener("click", function () {
        stopClickAudio();
        if (detailModal) detailModal.classList.add("hidden");
        selectedLogIndex = null;
      });
    }

    if (deleteLogBtn) {
      deleteLogBtn.addEventListener("click", async function () {
        if (selectedLogIndex === null) return;
        stopClickAudio();
        observations.splice(selectedLogIndex, 1);
        persistLocalObservations();
        if (currentObsIndex >= observations.length) {
          currentObsIndex = Math.max(0, observations.length - 1);
        }
        selectedLogIndex = null;
        if (detailModal) detailModal.classList.add("hidden");
        renderObservations();

        try {
          await syncToSharedJson();
        } catch (_) {}
      });
    }

    function fitDesktopCards() {
      const count = observations.length;
      if (!count) return;

      const width = typoContainer.clientWidth || window.innerWidth;
      const height = typoContainer.clientHeight || (window.innerHeight - 60);

      let cols = Math.ceil(Math.sqrt(count * (width / Math.max(height, 1))));
      cols = Math.max(1, Math.min(cols, count, 8));
      let rows = Math.max(1, Math.ceil(count / cols));

      function applyLayout(c, r, textPx, metaPx, padPx, gapPx) {
        const idxPx = Math.max(7, Math.round(metaPx * 0.85));
        typoContainer.style.setProperty("--grid-cols", String(c));
        typoContainer.style.setProperty("--grid-rows", String(r));
        typoContainer.style.setProperty("--card-text-size", textPx.toFixed(1) + "px");
        typoContainer.style.setProperty("--card-meta-size", metaPx.toFixed(1) + "px");
        typoContainer.style.setProperty("--card-index-size", idxPx + "px");
        typoContainer.style.setProperty("--card-pad", padPx + "px");
        typoContainer.style.setProperty("--card-gap", gapPx + "px");
      }

      const cellW = width / cols;
      const cellH = height / rows;

      let gapPx = count > 16 ? 6 : 10;
      let padPx = count > 16 ? 8 : 14;
      let textPx = Math.min(44, Math.max(9, Math.min(cellH * 0.34, cellW * 0.085)));
      let metaPx = Math.max(7.5, Math.min(12, textPx * 0.42));

      applyLayout(cols, rows, textPx, metaPx, padPx, gapPx);

      const cards = typoContainer.querySelectorAll(".overview-card");

      function hasAnyOverflow() {
        if (typoContainer.scrollHeight > typoContainer.clientHeight + 1 || typoContainer.scrollWidth > typoContainer.clientWidth + 1) {
          return true;
        }
        for (let i = 0; i < cards.length; i++) {
          const card = cards[i];
          const textEl = card.querySelector(".overview-text");
          if (card.scrollHeight > card.clientHeight + 1 || card.scrollWidth > card.clientWidth + 1) {
            return true;
          }
          if (textEl && (textEl.scrollHeight > textEl.clientHeight + 1 || textEl.scrollWidth > textEl.clientWidth + 1)) {
            return true;
          }
        }
        return false;
      }

      let guard = 0;
      while (hasAnyOverflow() && guard < 80) {
        if (textPx > 8) {
          textPx = Math.max(8, textPx * 0.9);
          metaPx = Math.max(7, textPx * 0.42);
        } else if (padPx > 4) {
          padPx = Math.max(4, padPx - 2);
        } else if (gapPx > 3) {
          gapPx = Math.max(3, gapPx - 2);
        } else if (cols < Math.min(count, 10)) {
          cols++;
          rows = Math.max(1, Math.ceil(count / cols));
          textPx = Math.max(8, textPx * 1.08);
        } else {
          break;
        }
        applyLayout(cols, rows, textPx, metaPx, padPx, gapPx);
        guard++;
      }
    }

    function renderObservations() {
      const keepOutline = typoContainer.classList.contains("outline-mode");
      const keepDrift = typoContainer.classList.contains("drift-active");
      typoContainer.innerHTML = "";

      if (!observations.length) {
        typoContainer.className = "typography-container desktop-overview";
        if (keepOutline) typoContainer.classList.add("outline-mode");
        if (keepDrift) typoContainer.classList.add("drift-active");
        typoContainer.style.setProperty("--grid-cols", "1");
        typoContainer.style.setProperty("--grid-rows", "1");
        typoContainer.innerHTML = `<article class="overview-card"><p class="overview-text"></p></article>`;
        if (obsSwipeCounter) obsSwipeCounter.textContent = "0 / 0";
        return;
      }

      if (isMobileView()) {
        typoContainer.className = "typography-container";
        if (keepOutline) typoContainer.classList.add("outline-mode");
        if (keepDrift) typoContainer.classList.add("drift-active");

        if (currentObsIndex >= observations.length) {
          currentObsIndex = observations.length - 1;
        }

        const obs = observations[currentObsIndex];
        const card = document.createElement("article");
        card.className = "mobile-single-obs";
        card.innerHTML = `
          <div class="mobile-single-meta">${obs.day} · ${obs.time}</div>
          <p class="mobile-single-text"></p>
          <div class="mobile-swipe-hint">← SWIPE VOOR VOLGENDE · TIK VOOR GELUID &amp; OPTIES</div>
        `;
        const mobileTextEl = card.querySelector(".mobile-single-text");
        card.addEventListener("click", function () {
          openDetailModal(currentObsIndex, mobileTextEl);
        });
        typoContainer.appendChild(card);

        if (obsSwipeCounter) {
          obsSwipeCounter.textContent = `${currentObsIndex + 1} / ${observations.length}`;
        }
      } else {
        typoContainer.className = "typography-container desktop-overview";
        if (keepOutline) typoContainer.classList.add("outline-mode");
        if (keepDrift) typoContainer.classList.add("drift-active");

        observations.forEach(function (obs, idx) {
          const card = document.createElement("article");
          card.className = "overview-card";
          card.innerHTML = `
            <div class="overview-meta">${obs.day} · ${obs.time}</div>
            <p class="overview-text"></p>
            <div class="overview-index">#${String(idx + 1).padStart(2, "0")}</div>
          `;
          const cardTextEl = card.querySelector(".overview-text");
          card.addEventListener("click", function () {
            openDetailModal(idx, cardTextEl);
          });
          typoContainer.appendChild(card);
        });

        requestAnimationFrame(fitDesktopCards);
      }
    }

    const openAddModalBtn = document.getElementById("open-add-modal");
    const addModal = document.getElementById("observation-modal");
    const closeAddModalBtn = document.getElementById("close-modal");
    const addForm = document.getElementById("add-log-form");
    const inputDay = document.getElementById("input-day");
    const inputTime = document.getElementById("input-time");

    function openNativePicker(inputEl) {
      if (!inputEl) return;
      if (typeof inputEl.showPicker === "function") {
        try {
          inputEl.showPicker();
        } catch (_) {
          inputEl.focus();
        }
      } else {
        inputEl.focus();
      }
    }

    if (inputDay) {
      inputDay.addEventListener("click", function () { openNativePicker(inputDay); });
    }
    if (inputTime) {
      inputTime.addEventListener("click", function () { openNativePicker(inputTime); });
    }

    if (openAddModalBtn && addModal) {
      openAddModalBtn.addEventListener("click", function () {
        if (addForm) addForm.reset();
        addModal.classList.remove("hidden");
      });
    }

    if (closeAddModalBtn && addModal) {
      closeAddModalBtn.addEventListener("click", function () {
        addModal.classList.add("hidden");
      });
    }

    if (addForm) {
      addForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        const rawDate = inputDay ? inputDay.value : "";
        const rawTime = inputTime ? inputTime.value : "";
        const textEl = document.getElementById("input-text");
        const text = textEl ? textEl.value.trim().toUpperCase() : "";

        if (rawDate && rawTime && text) {
          observations.push({
            day: formatDateString(rawDate),
            time: formatTimeString(rawTime),
            text: text
          });
          persistLocalObservations();
          currentObsIndex = observations.length - 1;
          addForm.reset();
          if (addModal) addModal.classList.add("hidden");
          renderObservations();

          try {
            await syncToSharedJson();
          } catch (_) {}
        }
      });
    }

    const toggleStyleBtn = document.getElementById("toggle-style");
    const toggleDriftBtn = document.getElementById("toggle-drift");

    if (toggleStyleBtn) {
      toggleStyleBtn.addEventListener("click", function () {
        typoContainer.classList.toggle("outline-mode");
      });
    }

    if (toggleDriftBtn) {
      toggleDriftBtn.addEventListener("click", function () {
        const isActive = typoContainer.classList.toggle("drift-active");
        toggleDriftBtn.textContent = isActive ? "DRIFT: ON" : "DRIFT: OFF";
      });
    }

    window.addEventListener("resize", renderObservations);
    renderObservations();
    loadSharedOrInitialObservations();
  }
  });

// Editie 5 (editie05.html): vaste pagina (geen pagina-scroll), scrollen draait de 3D-paal rond zijn as, stop bij laatste tekst
(function initEdition05SurveillanceTimeline() {
  const path = window.location.pathname.toLowerCase();
  const isEdition5Page =
    path.includes("editie05") ||
    path.includes("edition05") ||
    path.includes("editie5") ||
    path.includes("edition5") ||
    Boolean(document.querySelector("[data-edition-05], .edition05-stage, .page-edition-05"));

  if (!isEdition5Page) return;

  const POLE_MODEL_SRC = "beeld/surveillance_camera_cluster.glb";

  function parseMinutesFromTimeStr(timeStr) {
    if (!timeStr) return null;
    const cleaned = String(timeStr).trim();
    const amPmMatch = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
    if (amPmMatch) {
      let h = parseInt(amPmMatch[1], 10);
      const m = amPmMatch[2] ? parseInt(amPmMatch[2], 10) : 0;
      const period = amPmMatch[3].toUpperCase();
      if (period === "PM" && h < 12) h += 12;
      if (period === "AM" && h === 12) h = 0;
      return ((h * 60 + m) % 1440 + 1440) % 1440;
    }

    const h24Match = cleaned.match(/^(\d{1,2})(?::(\d{2}))?$/);
    if (h24Match) {
      const h = parseInt(h24Match[1], 10);
      const m = h24Match[2] ? parseInt(h24Match[2], 10) : 0;
      if (h >= 0 && h <= 24 && m >= 0 && m < 60) {
        return ((h * 60 + m) % 1440 + 1440) % 1440;
      }
    }
    return null;
  }

  function formatMinutesAs24h(totalMinutes) {
    const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
    const h = Math.floor(wrapped / 60);
    const m = wrapped % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  function applyHourThemeForHour(hour) {
    const root = document.documentElement;
    const body = document.body;

    root.classList.remove("site-hour-day", "site-hour-dusk", "site-hour-night");
    body.classList.remove("site-hour-day", "site-hour-dusk", "site-hour-night");

    let mode = "site-hour-day";
    if (hour >= 22 || hour < 6) {
      mode = "site-hour-night";
    } else if ((hour >= 6 && hour < 9) || (hour >= 18 && hour < 22)) {
      mode = "site-hour-dusk";
    }

    root.classList.add(mode);
    body.classList.add(mode);
  }

  function buildEdition05(observations) {
    if (!Array.isArray(observations) || !observations.length) return;

    // Vergrendel de pagina zodat de pagina zelf niet naar beneden scrollt
    window.scrollTo(0, 0);
    document.documentElement.style.overflow = "hidden";
    document.documentElement.style.height = "100vh";
    document.body.style.overflow = "hidden";
    document.body.style.height = "100vh";

    const host = document.querySelector("[data-edition-05]") || document.querySelector("main") || document.body;
    host.innerHTML = "";

    const count = observations.length;
    const maxSpinDeg = Math.max(120, (count - 1) * 75);
    const totalScrollUnits = Math.max(1800, count * 650);

    const parsedTimes = observations
      .map(function (obs) {
        return parseMinutesFromTimeStr(obs.time);
      })
      .filter(function (val) {
        return val !== null;
      });

    const startMinutes = parsedTimes.length ? parsedTimes[0] : 0;
    let endMinutes = parsedTimes.length ? parsedTimes[parsedTimes.length - 1] : 23 * 60 + 59;
    if (endMinutes <= startMinutes) {
      endMinutes += 24 * 60;
    }
    const clockSpanMinutes = Math.max(60, endMinutes - startMinutes);

    const stage = document.createElement("section");
    stage.className = "edition05-stage";
    stage.style.position = "fixed";
    stage.style.inset = "0";
    stage.style.width = "100vw";
    stage.style.height = "100vh";
    stage.style.overflow = "hidden";

    // 1. Klok rechtsboven met doorlopende 24-uursweergave
    const clock = document.createElement("div");
    clock.className = "edition05-clock";
    clock.innerHTML = `
      <span class="clock-time" id="ed05-clock-time">${formatMinutesAs24h(startMinutes)}</span>
      <span class="clock-day" id="ed05-clock-day">${observations[0].day || "24H"}</span>
    `;

    // 2. Centrale 3D-camerapaal die rond zijn eigen verticale as draait
    const poleLayer = document.createElement("div");
    poleLayer.className = "edition05-pole-layer";

    const modelViewer = document.createElement("model-viewer");
    modelViewer.className = "edition05-pole-3d";
    modelViewer.src = encodeURI(POLE_MODEL_SRC);
    modelViewer.alt = "3D Surveillance Camera Pole";
    modelViewer.setAttribute("interaction-prompt", "none");
    modelViewer.setAttribute("shadow-intensity", "0.8");
    modelViewer.setAttribute("exposure", "1.05");
    modelViewer.setAttribute("camera-orbit", "0deg 88deg 105%");
    modelViewer.setAttribute("orientation", "0deg 0deg 0deg");
    modelViewer.setAttribute("field-of-view", "28deg");
    poleLayer.appendChild(modelViewer);

    // 3. Typografie-slots (willekeurig links of rechts)
    const slotsLayer = document.createElement("div");
    slotsLayer.className = "edition05-slots-layer";

    const slotEls = observations.map(function (obs, idx) {
      const side = Math.random() < 0.5 ? "side-left" : "side-right";
      const article = document.createElement("article");
      article.className = "edition05-slot " + side + (idx === 0 ? " is-active" : "");
      article.dataset.time = obs.time || "";
      article.dataset.day = obs.day || "";

      article.innerHTML = `
        <span class="edition05-slot-meta">${[obs.day, obs.time].filter(Boolean).join(" · ")}</span>
        <h2 class="edition05-slot-text">${obs.text || ""}</h2>
      `;

      slotsLayer.appendChild(article);
      return article;
    });

    // 4. Knoppen onderin
    const controls = document.createElement("div");
    controls.className = "edition05-controls";
    controls.innerHTML = `
      <button type="button" class="edition05-turn-btn" id="ed05-prev-btn">← DRAAI</button>
      <span id="ed05-slot-counter" style="font-size:0.78rem;letter-spacing:0.08em;">1 / ${count}</span>
      <button type="button" class="edition05-turn-btn" id="ed05-next-btn">DRAAI →</button>
    `;

    stage.appendChild(clock);
    stage.appendChild(poleLayer);
    stage.appendChild(slotsLayer);
    stage.appendChild(controls);
    host.appendChild(stage);

    const clockTimeEl = document.getElementById("ed05-clock-time");
    const clockDayEl = document.getElementById("ed05-clock-day");
    const counterEl = document.getElementById("ed05-slot-counter");
    const prevBtn = document.getElementById("ed05-prev-btn");
    const nextBtn = document.getElementById("ed05-next-btn");

    let scrollUnits = 0;
    let activeIndex = -1;
    let lastClockStr = "";

    function renderFromUnits() {
      // Klemt tussen 0 en totalScrollUnits zodat het exact stopt bij de laatste tekst
      scrollUnits = Math.min(totalScrollUnits, Math.max(0, scrollUnits));
      const progress = scrollUnits / totalScrollUnits;
      const yawDeg = progress * maxSpinDeg;

      // Draait het model rond zijn eigen verticale as
      modelViewer.setAttribute("orientation", `0deg 0deg ${yawDeg.toFixed(1)}deg`);

      // Doorlopende 24-uursklok
      const currentMinutes = startMinutes + progress * clockSpanMinutes;
      const formattedTime = formatMinutesAs24h(currentMinutes);
      const currentHour = Math.floor((((Math.round(currentMinutes) % 1440) + 1440) % 1440) / 60);

      if (formattedTime !== lastClockStr) {
        lastClockStr = formattedTime;
        if (clockTimeEl) clockTimeEl.textContent = formattedTime;
        applyHourThemeForHour(currentHour);
      }

      // Actieve tekstslot: blijft langer zichtbaar per stap
      const nextIndex = Math.min(
        count - 1,
        Math.max(0, Math.round(progress * (count - 1)))
      );

      if (nextIndex !== activeIndex) {
        activeIndex = nextIndex;
        slotEls.forEach(function (el, i) {
          el.classList.toggle("is-active", i === activeIndex);
        });

        const currentObs = observations[activeIndex];
        if (clockDayEl && currentObs.day) clockDayEl.textContent = currentObs.day;
        if (counterEl) counterEl.textContent = `${activeIndex + 1} / ${count}`;
      }
    }

    function stepByUnits(delta) {
      scrollUnits += delta;
      renderFromUnits();
    }

    // Scrollen met muiswiel / trackpad draait de paal in plaats van de pagina te verschuiven
    window.addEventListener(
      "wheel",
      function (e) {
        e.preventDefault();
        window.scrollTo(0, 0);
        const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        stepByUnits(delta);
      },
      { passive: false }
    );

    // Touch / vegen op mobiel of trackpad
    let touchStartY = null;
    window.addEventListener(
      "touchstart",
      function (e) {
        if (e.touches && e.touches.length) {
          touchStartY = e.touches[0].clientY;
        }
      },
      { passive: true }
    );

    window.addEventListener(
      "touchmove",
      function (e) {
        if (touchStartY === null || !e.touches || !e.touches.length) return;
        e.preventDefault();
        window.scrollTo(0, 0);
        const currentY = e.touches[0].clientY;
        const deltaY = touchStartY - currentY;
        touchStartY = currentY;
        stepByUnits(deltaY * 1.4);
      },
      { passive: false }
    );

    // Pijltjestoetsen en knoppen
    function jumpToSlot(targetIdx) {
      const boundedIdx = Math.min(count - 1, Math.max(0, targetIdx));
      const ratio = count <= 1 ? 0 : boundedIdx / (count - 1);
      scrollUnits = ratio * totalScrollUnits;
      renderFromUnits();
    }

    window.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        jumpToSlot((activeIndex < 0 ? 0 : activeIndex) + 1);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        jumpToSlot((activeIndex < 0 ? 0 : activeIndex) - 1);
      }
    });

    if (prevBtn) {
      prevBtn.addEventListener("click", function () {
        jumpToSlot((activeIndex < 0 ? 0 : activeIndex) - 1);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener("click", function () {
        jumpToSlot((activeIndex < 0 ? 0 : activeIndex) + 1);
      });
    }

    renderFromUnits();
  }

  fetch("data.json", { cache: "no-store" })
    .then(function (res) {
      if (!res.ok) throw new Error("Kon data.json niet laden");
      return res.json();
    })
    .then(function (data) {
      const list = Array.isArray(data && data.observations) ? data.observations : [];
      buildEdition05(list);
    })
    .catch(function (err) {
      console.error("[EDITION 05] Fout bij laden van data.json:", err);
    });
})();

// Editie 06: De pagina is een kaart (random zoom + chronologisch bladeren met pijltjes)
(function initEdition06Map() {
  const section = document.getElementById("edition-06-map");
  const viewport = document.getElementById("map-viewport");
  const world = document.getElementById("map-world");
  const pinsLayer = document.getElementById("map-pins-layer");
  const routeLine = document.getElementById("map-route-line");
  const readoutEl = document.getElementById("map-coord-readout");
  const inspectorMeta = document.getElementById("map-inspector-meta");
  const inspectorText = document.getElementById("map-inspector-text");
  const randomZoomBtn = document.getElementById("map-random-zoom-btn");
  const resetZoomBtn = document.getElementById("map-reset-zoom-btn");

  if (!section || !viewport || !world || !pinsLayer || !routeLine) return;

  const WORLD_W = 1600;
  const WORLD_H = 1100;
  const ZOOMED_SCALE = 1.65;

  const fallbackNodes = [
    { day: "MON 5 OCT", time: "2AM", text: "MAN STANDING STILL IN THE RAIN WITHOUT UMBRELLA", x: 240, y: 520, zone: "KADE & REGENKRUISING" },
    { day: "TUE 6 OCT", time: "11PM", text: "NEON SIGN FLICKERING ABOVE EMPTY TRAM STOP", x: 545, y: 517, zone: "TRAMKRUISING" },
    { day: "WED 7 OCT", time: "8AM", text: "WARM BAKERY STEAM CROSSING COLD PAVEMENT", x: 740, y: 260, zone: "BLOK NOORD" },
    { day: "THU 8 OCT", time: "4PM", text: "SHADOWS STRETCHING ACROSS PARK PATH", x: 1180, y: 340, zone: "PARKSTROOK" },
    { day: "FRI 9 OCT", time: "9PM", text: "LATE CYCLIST BELL ECHOING BETWEEN BRICK WALLS", x: 760, y: 760, zone: "BLOK ZUID" }
  ];

  const zoneSpots = [
    { x: 240, y: 520, zone: "KADE & REGENKRUISING" },
    { x: 545, y: 517, zone: "TRAMKRUISING" },
    { x: 740, y: 260, zone: "BLOK NOORD" },
    { x: 1180, y: 340, zone: "PARKSTROOK" },
    { x: 760, y: 760, zone: "BLOK ZUID" },
    { x: 310, y: 320, zone: "KADE NOORD" },
    { x: 920, y: 240, zone: "NOORDPAS" },
    { x: 1260, y: 680, zone: "OOSTKANT" },
    { x: 520, y: 860, zone: "ZUIDKRUISING" }
  ];

  function parseTimeToMinutes(timeStr) {
    if (!timeStr) return 12 * 60;
    const clean = timeStr.trim().toUpperCase();

    const amPm = clean.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/);
    if (amPm) {
      let hours = parseInt(amPm[1], 10) % 12;
      const mins = amPm[2] ? parseInt(amPm[2], 10) : 0;
      if (amPm[3] === "PM") hours += 12;
      return hours * 60 + mins;
    }

    const h24 = clean.match(/^(\d{1,2})(?::(\d{2}))?$/);
    if (h24) {
      const hours = Math.max(0, Math.min(23, parseInt(h24[1], 10)));
      const mins = h24[2] ? Math.max(0, Math.min(59, parseInt(h24[2], 10))) : 0;
      return hours * 60 + mins;
    }

    return 12 * 60;
  }

  function parseDayScore(dayStr, fallbackIdx) {
    if (!dayStr) return fallbackIdx * 100000;
    const parsedDate = Date.parse(dayStr);
    if (!Number.isNaN(parsedDate)) return parsedDate;

    const weekdayOrder = {
      mon: 1, maandag: 1,
      tue: 2, dinsdag: 2,
      wed: 3, woensdag: 3,
      thu: 4, donderdag: 4,
      fri: 5, vrijdag: 5,
      sat: 6, zaterdag: 6,
      sun: 7, zondag: 7
    };
    const lower = dayStr.toLowerCase();
    const dayNumMatch = lower.match(/\b(\d{1,2})\b/);
    const dayNum = dayNumMatch ? parseInt(dayNumMatch[1], 10) : 0;

    for (const key in weekdayOrder) {
      if (lower.includes(key)) {
        return (dayNum * 100 + weekdayOrder[key]) * 100000;
      }
    }
    if (dayNum > 0) return dayNum * 100000;
    return fallbackIdx * 100000;
  }

  function getChronologicalOrder(nodes) {
    return nodes
      .map(function (node, idx) {
        return {
          idx: idx,
          score: parseDayScore(node.day, idx) + parseTimeToMinutes(node.time)
        };
      })
      .sort(function (a, b) {
        if (a.score !== b.score) return a.score - b.score;
        return a.idx - b.idx;
      })
      .map(function (entry) {
        return entry.idx;
      });
  }

  let activeNodes = fallbackNodes.slice();
  let chronoOrder = getChronologicalOrder(activeNodes);
  let panX = 0;
  let panY = 0;
  let zoomScale = 1;
  let focusedNodeIndex = null;

  function applyTransform() {
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    const scaledW = WORLD_W * zoomScale;
    const scaledH = WORLD_H * zoomScale;

    const minX = Math.min(0, vw - scaledW);
    const minY = Math.min(0, vh - scaledH);
    panX = Math.max(minX, Math.min(0, panX));
    panY = Math.max(minY, Math.min(0, panY));

    world.style.transform = `translate3d(${Math.round(panX)}px, ${Math.round(panY)}px, 0) scale(${zoomScale})`;

    if (readoutEl) {
      const centerX = (Math.abs(panX) + vw / 2) / zoomScale;
      const centerY = (Math.abs(panY) + vh / 2) / zoomScale;
      const zoneName = centerX < 520 ? "KADE & WATER" : centerX < 980 ? "STADSBLOKKEN & TRAM" : "PARKSTROOK";
      const chronoPos = focusedNodeIndex !== null ? chronoOrder.indexOf(focusedNodeIndex) + 1 : 0;
      const zoomLabel = focusedNodeIndex !== null
        ? ` · CHRONO ${chronoPos}/${chronoOrder.length}`
        : "";
      readoutEl.textContent = `SECTIE: ${zoneName} · X:${Math.round(centerX)} Y:${Math.round(centerY)}${zoomLabel}`;
    }
  }

  function focusObservationAtIndex(idx, playSound) {
    if (!activeNodes.length) return;
    const total = activeNodes.length;
    const safeIdx = ((idx % total) + total) % total;
    const node = activeNodes[safeIdx];

    focusedNodeIndex = safeIdx;
    zoomScale = ZOOMED_SCALE;

    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    panX = vw / 2 - node.x * zoomScale;
    panY = vh / 2 - node.y * zoomScale;
    applyTransform();

    const pinButtons = pinsLayer.querySelectorAll(".map-pin");
    pinButtons.forEach(function (btn, i) {
      btn.classList.toggle("active", i === safeIdx);
      btn.classList.toggle("zoomed-focus", i === safeIdx);
    });

    const chronoPos = chronoOrder.indexOf(safeIdx) + 1;
    if (inspectorMeta) {
      inspectorMeta.textContent = [node.day, node.time, node.zone, `CHRONOLOGISCH ${chronoPos}/${total}`]
        .filter(Boolean)
        .join(" · ");
    }
    if (inspectorText) {
      inspectorText.textContent = node.text;
    }

    if (playSound) {
      playPinTone(safeIdx);
    }
  }

  function stepChronological(delta) {
    if (!chronoOrder.length) return;
    const currentPos = focusedNodeIndex !== null ? chronoOrder.indexOf(focusedNodeIndex) : -1;
    const basePos = currentPos >= 0 ? currentPos : 0;
    const nextPos = ((basePos + delta) % chronoOrder.length + chronoOrder.length) % chronoOrder.length;
    focusObservationAtIndex(chronoOrder[nextPos], true);
  }

  function resetZoomView() {
    focusedNodeIndex = null;
    zoomScale = 1;
    pinsLayer.querySelectorAll(".map-pin").forEach(function (btn) {
      btn.classList.remove("zoomed-focus");
    });
    applyTransform();
  }

  if (randomZoomBtn) {
    randomZoomBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (!activeNodes.length) return;
      let randomIdx = Math.floor(Math.random() * activeNodes.length);
      if (activeNodes.length > 1 && randomIdx === focusedNodeIndex) {
        randomIdx = (randomIdx + 1) % activeNodes.length;
      }
      focusObservationAtIndex(randomIdx, true);
    });
  }

  if (resetZoomBtn) {
    resetZoomBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      resetZoomView();
    });
  }

  let dragging = false;
  let activePointerId = null;
  let lastX = 0;
  let lastY = 0;

  viewport.addEventListener("pointerdown", function (e) {
    if (e.target.closest(".map-pin")) return;
    dragging = true;
    activePointerId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    if (viewport.setPointerCapture) {
      try { viewport.setPointerCapture(e.pointerId); } catch (_) {}
    }
  });

  viewport.addEventListener("pointermove", function (e) {
    if (!dragging || e.pointerId !== activePointerId) return;
    panX += e.clientX - lastX;
    panY += e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    applyTransform();
  });

  function stopDragging(e) {
    if (!dragging) return;
    if (e && activePointerId !== null && e.pointerId !== activePointerId) return;
    dragging = false;
    activePointerId = null;
  }

  viewport.addEventListener("pointerup", stopDragging);
  viewport.addEventListener("pointercancel", stopDragging);

  document.addEventListener("keydown", function (e) {
    const isEdition06 = document.body.classList.contains("page-edition-06") || section.offsetParent !== null;
    if (!isEdition06) return;

    if (focusedNodeIndex !== null && activeNodes.length > 0) {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        stepChronological(1);
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        stepChronological(-1);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        resetZoomView();
        return;
      }
    }

    const step = 80;
    if (e.key === "ArrowLeft") { e.preventDefault(); panX += step; applyTransform(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); panX -= step; applyTransform(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); panY += step; applyTransform(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); panY -= step; applyTransform(); }
  });

  function playPinTone(idx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(220 + idx * 45, ctx.currentTime);
      gain.gain.setValueAtTime(0.03, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.23);
      setTimeout(function () { ctx.close().catch(function () {}); }, 260);
    } catch (_) {}
  }

  function renderMapNodes(nodes) {
    activeNodes = nodes;
    chronoOrder = getChronologicalOrder(activeNodes);
    focusedNodeIndex = null;
    pinsLayer.innerHTML = "";
    const points = [];

    nodes.forEach(function (node, idx) {
      points.push(`${node.x},${node.y}`);

      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "map-pin";
      pin.style.left = node.x + "px";
      pin.style.top = node.y + "px";
      const pinLabel = node.time ? `${String(idx + 1).padStart(2, "0")} · ${node.time}` : String(idx + 1).padStart(2, "0");
      pin.textContent = pinLabel;

      pin.addEventListener("click", function (e) {
        e.stopPropagation();
        focusObservationAtIndex(idx, true);
      });

      pinsLayer.appendChild(pin);
    });

    routeLine.setAttribute("points", points.join(" "));
  }

  loadTypographyObservationsForEditions().then(function (obsList) {
    if (obsList.length > 0) {
      const mappedNodes = obsList.map(function (obs, idx) {
        const spot = zoneSpots[idx % zoneSpots.length];
        const offsetCycle = Math.floor(idx / zoneSpots.length);
        return {
          day: obs.day,
          time: obs.time,
          text: obs.text,
          x: Math.max(120, Math.min(WORLD_W - 140, spot.x + offsetCycle * 65)),
          y: Math.max(120, Math.min(WORLD_H - 120, spot.y + ((offsetCycle % 2 === 0 ? 1 : -1) * 55))),
          zone: spot.zone
        };
      });
      renderMapNodes(mappedNodes);
    } else {
      renderMapNodes(fallbackNodes);
    }
    applyTransform();
  });

  window.addEventListener("resize", applyTransform);
  applyTransform();
})();

// Gedeelde helper: haalt observaties uit de typografie-opslag (en optioneel data.json)
async function loadTypographyObservationsForEditions() {
  const STORAGE_KEY = "street_observations_v4";
  let items = [];

  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(raw) && raw.length > 0) {
      items = raw.slice();
    }
  } catch (_) {}

  if (items.length === 0) {
    try {
      const res = await fetch("data.json", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json)) {
          items = json;
        } else if (json && Array.isArray(json.observations)) {
          items = json.observations;
        }
      }
    } catch (_) {}
  }

  return items
    .map(function (entry, index) {
      if (typeof entry === "string") {
        return {
          id: index,
          day: "LOG",
          time: "",
          text: entry.trim()
        };
      }
      return {
        id: entry.id || index,
        day: (entry.day || entry.date || "LOG").toString().trim(),
        time: (entry.time || entry.hour || "").toString().trim(),
        text: (entry.text || entry.observation || entry.title || "").toString().trim()
      };
    })
    .filter(function (item) {
      return item.text.length > 0;
    });
}

// Zet een tijdstring (zoals "2AM", "11PM", "08:30", "16:00") om naar een uur tussen 0 en 23
function parseObservationHour(timeStr, fallbackIndex) {
  if (timeStr) {
    const clean = timeStr.trim().toUpperCase();

    // 12-uurs notatie zoals "2AM", "11:30 PM"
    const amPmMatch = clean.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/);
    if (amPmMatch) {
      let h = parseInt(amPmMatch[1], 10) % 12;
      if (amPmMatch[3] === "PM") h += 12;
      return Math.max(0, Math.min(23, h));
    }

    // 24-uurs notatie zoals "8:00", "21:15", "09"
    const h24Match = clean.match(/^(\d{1,2})(?::(\d{2}))?$/);
    if (h24Match) {
      const h = parseInt(h24Match[1], 10);
      if (h >= 0 && h <= 23) return h;
    }
  }

  // Gelijkmatige spreiding over de dag als er geen geldige tijd staat
  return Math.floor((fallbackIndex * 24) / Math.max(1, fallbackIndex + 6)) % 24;
}

// Forceer dat de observaties uit data.json worden gebruikt wanneer street_observations_v4 is gewist
(function syncDataJsonOnEmptyStorage() {
  const STORAGE_KEY = "street_observations_v4";

  async function applyDataJsonObservations() {
    const existingRaw = localStorage.getItem(STORAGE_KEY);
    let hasSavedItems = false;

    if (existingRaw) {
      try {
        const parsed = JSON.parse(existingRaw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          hasSavedItems = true;
        }
      } catch (_) {}
    }

    if (hasSavedItems) return;

    try {
      const res = await fetch("data.json", { cache: "no-store" });
      if (!res.ok) return;

      const json = await res.json();
      const rawList = Array.isArray(json)
        ? json
        : (json && Array.isArray(json.observations) ? json.observations : []);

      if (!rawList.length) return;

      const normalized = rawList
        .map(function (entry, idx) {
          if (typeof entry === "string") {
            return {
              id: entry + "_" + idx,
              day: "LOG",
              time: "",
              text: entry.trim()
            };
          }
          return {
            id: entry.id || ((entry.text || "") + "_" + idx),
            day: (entry.day || entry.date || "LOG").toString().trim(),
            time: (entry.time || entry.hour || "").toString().trim(),
            text: (entry.text || entry.observation || entry.title || "").toString().trim()
          };
        })
        .filter(function (item) {
          return item.text.length > 0;
        });

      if (!normalized.length) return;

      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));

      // Als de typografie-lijst op de pagina al gerenderd is met de standaarditems,
      // werk de zichtbare tekstknopen/kaarten dan bij met de data.json-items
      const obsContainer = document.querySelector(
        "#observations-list, #observation-list, .observations-grid, .observations-container, [data-observations]"
      );
      if (obsContainer) {
        const cards = obsContainer.querySelectorAll(
          ".observation-item, .obs-card, .observation-card, article, li"
        );
        if (cards.length > 0) {
          cards.forEach(function (card, idx) {
            const item = normalized[idx % normalized.length];
            const textEl = card.querySelector(
              ".obs-text, .observation-text, .text, p, h2, h3, [data-obs-text]"
            ) || card;
            textEl.textContent = item.text;
          });
        }
      }

      // Laat Editie 05 en Editie 06 opnieuw inladen met de verse data.json-items
      window.dispatchEvent(new CustomEvent("observations:reloaded", { detail: normalized }));
    } catch (_) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyDataJsonObservations);
  } else {
    applyDataJsonObservations();
  }
})();

// Artistieke index: kleine lichtcirkel met de muis + telkens 1 link voor 1 seconde onthuld
(function initArtisticSpotlightIndex() {
  const stage = document.querySelector(".page-art-index #spotlight-stage");
  if (!stage) return;

  const nodes = Array.from(stage.querySelectorAll(".spotlight-node"));
  if (!nodes.length) return;

  const LIT_RADIUS = 120;
  const REVEAL_INTERVAL_MS = 6000; // om de 6 seconden 1 link onthullen
  const REVEAL_DURATION_MS = 1000; // 1 seconde zichtbaar
  let lastRevealedIndex = -1;
  let peekTimeoutId = null;

  function updateBeam(clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, clientY - rect.top));

    stage.style.setProperty("--mx", x + "px");
    stage.style.setProperty("--my", y + "px");

    nodes.forEach(function (node) {
      const nRect = node.getBoundingClientRect();
      const nx = nRect.left + nRect.width / 2 - rect.left;
      const ny = nRect.top + nRect.height / 2 - rect.top;
      const dist = Math.hypot(x - nx, y - ny);
      node.classList.toggle("is-lit", dist <= LIT_RADIUS);
    });
  }

  function revealSingleLinkForOneSecond() {
    nodes.forEach(function (node) {
      node.classList.remove("is-peeking");
    });
    if (peekTimeoutId) {
      window.clearTimeout(peekTimeoutId);
    }

    let nextIndex = Math.floor(Math.random() * nodes.length);
    if (nodes.length > 1 && nextIndex === lastRevealedIndex) {
      nextIndex = (nextIndex + 1) % nodes.length;
    }
    lastRevealedIndex = nextIndex;

    const chosen = nodes[nextIndex];
    chosen.classList.add("is-peeking");

    peekTimeoutId = window.setTimeout(function () {
      chosen.classList.remove("is-peeking");
    }, REVEAL_DURATION_MS);
  }

  window.addEventListener("pointermove", function (e) {
    updateBeam(e.clientX, e.clientY);
  });

  window.addEventListener("pointerdown", function (e) {
    updateBeam(e.clientX, e.clientY);
  });

  const rect = stage.getBoundingClientRect();
  updateBeam(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);

  window.setInterval(revealSingleLinkForOneSecond, REVEAL_INTERVAL_MS);
})();

// Duidelijkere schakelaarklik bij hover én bij klikken op de zaklamp
(function initFlashlightSwitchSound() {
  const lampLinks = document.querySelectorAll(".flashlight-back-link");
  if (!lampLinks.length) return;

  let audioCtx = null;

  function getAudioContext() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function playSwitchClick(isPress) {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;

      // Eerste tik (veer/contact)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = "square";
      osc1.frequency.setValueAtTime(isPress ? 1450 : 1150, now);
      osc1.frequency.exponentialRampToValueAtTime(220, now + 0.025);

      gain1.gain.setValueAtTime(isPress ? 0.14 : 0.08, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.03);

      // Tweede tik (mechanische aanslag vlak erna)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(isPress ? 2100 : 1650, now + 0.022);
      osc2.frequency.exponentialRampToValueAtTime(340, now + 0.055);

      gain2.gain.setValueAtTime(isPress ? 0.12 : 0.06, now + 0.022);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.022);
      osc2.stop(now + 0.065);
    } catch (_) {}
  }

  lampLinks.forEach(function (link) {
    link.addEventListener("pointerenter", function () {
      playSwitchClick(false);
    });

    link.addEventListener("click", function (e) {
      const href = link.getAttribute("href");
      if (!href || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      e.preventDefault();
      playSwitchClick(true);

      window.setTimeout(function () {
        window.location.href = href;
      }, 95);
    });
  });
})();

(function initPhotoGallery() {
  const container = document.querySelector("[data-photo-gallery]");
  const sourceGrid = document.getElementById("gallery-grid");
  const targetGrid = document.getElementById("photo-infinite-grid");
  if (!container || !sourceGrid || !targetGrid) return;

  const cols = 4;

  const ARTBOARD_PHOTOS = [
    "beeld/Artboard 1.png",
    "beeld/Artboard 2.png",
    "beeld/Artboard 3.png",
    "beeld/Artboard 4.png",
    "beeld/Artboard 5.png",
    "beeld/Artboard 6.png",
    "beeld/Artboard 7.png",
    "beeld/Artboard 8.png",
    "beeld/Artboard 9.png",
    "beeld/Artboard 10.png"
  ];

  let targetRatioX = 0.5;
  let targetRatioY = 0.5;
  let smoothRatioX = 0.5;
  let smoothRatioY = 0.5;

  let minX = 0;
  let maxX = 0;
  let minY = 0;
  let maxY = 0;
  let lastSignature = "";

  const photoModal = document.getElementById("photo-modal");
  const modalImg = document.getElementById("modal-img");
  const closePhotoModalBtn = document.getElementById("close-photo-modal");

  function isPhotoModalOpen() {
    if (!photoModal) return false;
    return (
      !photoModal.classList.contains("hidden") &&
      window.getComputedStyle(photoModal).display !== "none"
    );
  }

  function openPhotoLightbox(src, alt) {
    if (!photoModal || !modalImg) return;
    modalImg.src = src;
    modalImg.alt = alt || "Vergrote observatiefoto";
    photoModal.classList.remove("hidden");
    photoModal.style.display = "flex";
  }

  function closePhotoLightbox() {
    if (!photoModal || !modalImg) return;
    photoModal.classList.add("hidden");
    photoModal.style.display = "";
    modalImg.src = "";
  }

  if (closePhotoModalBtn) {
    closePhotoModalBtn.addEventListener("click", closePhotoLightbox);
  }

  if (photoModal) {
    photoModal.addEventListener("click", function (e) {
      if (e.target === photoModal) {
        closePhotoLightbox();
      }
    });
  }

  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && isPhotoModalOpen()) {
      closePhotoLightbox();
    }
  });

  function collectSourcePhotos() {
    const imgs = Array.from(sourceGrid.querySelectorAll("img"));
    const fromGrid = imgs
      .map(function (img, idx) {
        const src = img.getAttribute("src") || img.currentSrc || "";
        const clickable = img.closest("button, a, [role='button'], .gallery-card, figure") || img;
        return {
          src: src.trim(),
          alt: img.getAttribute("alt") || `Artboard ${idx + 1}`,
          clickable: clickable
        };
      })
      .filter(function (item) {
        return Boolean(item.src);
      });

    if (fromGrid.length > 0) {
      return fromGrid;
    }

    return ARTBOARD_PHOTOS.map(function (src, idx) {
      return {
        src: src,
        alt: `Artboard ${idx + 1}`,
        clickable: null
      };
    });
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function updateBounds() {
    const viewW = Math.max(1, container.clientWidth || window.innerWidth);
    const viewH = Math.max(1, container.clientHeight || window.innerHeight);
    const gridW = targetGrid.scrollWidth;
    const gridH = targetGrid.scrollHeight;

    if (gridW <= 0 || gridH <= 0) {
      minX = 0;
      maxX = 0;
      minY = 0;
      maxY = 0;
      return;
    }

    minX = gridW > viewW ? viewW - gridW : (viewW - gridW) * 0.5;
    maxX = gridW > viewW ? 0 : (viewW - gridW) * 0.5;

    minY = gridH > viewH ? viewH - gridH : (viewH - gridH) * 0.5;
    maxY = gridH > viewH ? 0 : (viewH - gridH) * 0.5;
  }

  function rebuildTiles(force) {
    const photos = collectSourcePhotos();
    const signature = photos.map((p) => p.src).join("|");
    if (!force && signature === lastSignature && targetGrid.children.length > 0) {
      updateBounds();
      return;
    }
    lastSignature = signature;

    if (!photos.length) {
      targetGrid.innerHTML = "";
      updateBounds();
      return;
    }

    const fragment = document.createDocumentFragment();

    photos.forEach(function (sourceItem, i) {
      const figure = document.createElement("figure");
      figure.className = "photo-infinite-card";
      figure.style.cursor = "pointer";

      const img = document.createElement("img");
      img.alt = sourceItem.alt;
      img.loading = "eager";

      // Probeert eerst exacte src; faalt dit, dan encodeURI als backup
      img.addEventListener("error", function onImgError() {
        if (!img.dataset.triedEncode) {
          img.dataset.triedEncode = "1";
          img.src = encodeURI(sourceItem.src);
        } else {
          img.removeEventListener("error", onImgError);
          console.warn("Kon afbeelding niet laden:", sourceItem.src);
        }
      });

      img.addEventListener("load", function () {
        requestAnimationFrame(updateBounds);
      });

      img.src = sourceItem.src;
      figure.appendChild(img);

      figure.addEventListener("click", function (e) {
        e.stopPropagation();
        openPhotoLightbox(img.currentSrc || img.src, sourceItem.alt);
        if (sourceItem.clickable && sourceItem.clickable !== img) {
          sourceItem.clickable.click();
        }
      });

      fragment.appendChild(figure);
    });

    targetGrid.style.setProperty("--grid-cols", String(cols));
    targetGrid.innerHTML = "";
    targetGrid.appendChild(fragment);

    requestAnimationFrame(updateBounds);
  }

  const observer = new MutationObserver(function () {
    rebuildTiles(false);
  });

  observer.observe(sourceGrid, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["src"]
  });

  rebuildTiles(true);
  window.addEventListener("DOMContentLoaded", function () {
    rebuildTiles(true);
  });
  window.addEventListener("load", function () {
    rebuildTiles(true);
    updateBounds();
  });
  setTimeout(function () {
    rebuildTiles(true);
    updateBounds();
  }, 500);

  window.addEventListener("mousemove", function (e) {
    if (isPhotoModalOpen()) return;
    const viewW = Math.max(1, window.innerWidth);
    const viewH = Math.max(1, window.innerHeight);
    targetRatioX = clamp(e.clientX / viewW, 0, 1);
    targetRatioY = clamp(e.clientY / viewH, 0, 1);
  });

  function animate() {
    if (isPhotoModalOpen()) {
      requestAnimationFrame(animate);
      return;
    }

    const ease = 0.08;
    smoothRatioX += (targetRatioX - smoothRatioX) * ease;
    smoothRatioY += (targetRatioY - smoothRatioY) * ease;

    const x = maxX + (minX - maxX) * smoothRatioX;
    const y = maxY + (minY - maxY) * smoothRatioY;

    const clampedX = clamp(x, minX, maxX);
    const clampedY = clamp(y, minY, maxY);

    targetGrid.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0px)`;
    requestAnimationFrame(animate);
  }

  window.addEventListener("resize", updateBounds);
  requestAnimationFrame(animate);
})();

// Hele website past gedrag aan op het lokale uur van de gebruiker (zonder klok of schakelaar)
(function initSiteHourlyBehavior() {
  document.body.classList.add("bb-surveillance");

  function getHourRegime(date) {
    const hour = date.getHours();
    if (hour >= 6 && hour < 18) return "day";
    if (hour >= 18 && hour < 22) return "dusk";
    return "night";
  }

  function applyHourlyBehavior() {
    const now = new Date();
    const regime = getHourRegime(now);

    document.body.classList.remove("site-hour-day", "site-hour-dusk", "site-hour-night");
    document.body.classList.add("site-hour-" + regime);

    // Op de zwarte indexpagina (zonder #spotlight-stage aanpassing nodig, enkel lichtstraal-sfeer)
    const candidates = Array.from(
      document.querySelectorAll(".cctv-monitor, .observation-card, .spotlight-node")
    );

    candidates.forEach(function (el) {
      el.classList.remove("night-solo-target", "night-dimmed");
    });

    if (regime === "night" && candidates.length > 0) {
      const idx = now.getHours() % candidates.length;
      const chosen = candidates[idx];

      // Op de indexpagina alleen de gekozen link vergroten zonder alle andere permanent zichtbaar te maken
      if (chosen.classList.contains("spotlight-node")) {
        chosen.style.transform = "translate(-50%, -50%) scale(1.85)";
      } else {
        chosen.classList.add("night-solo-target");
        candidates.forEach(function (other, i) {
          if (i !== idx) {
            other.classList.add("night-dimmed");
          }
        });
      }
    } else {
      document.querySelectorAll(".spotlight-node").forEach(function (node) {
        node.style.transform = "translate(-50%, -50%)";
      });
    }
  }

  applyHourlyBehavior();
  window.setInterval(applyHourlyBehavior, 30000);
})();

// Haal observaties uit data.json op als gedeelde bron voor de pagina's
(function loadStreetObservationsJson() {
  fetch("data.json")
    .then(function (response) {
      if (!response.ok) {
        throw new Error("HTTP " + response.status + " bij laden van data.json");
      }
      return response.json();
    })
    .then(function (jsonData) {
      const list = Array.isArray(jsonData)
        ? jsonData
        : Array.isArray(jsonData && jsonData.observations)
          ? jsonData.observations
          : [];

      window.STREET_OBSERVATIONS = list;
      window.STREET_PHOTOS = Array.isArray(jsonData && jsonData.photos) ? jsonData.photos : [];

      document.dispatchEvent(
        new CustomEvent("street-observations-loaded", {
          detail: { observations: list, photos: window.STREET_PHOTOS }
        })
      );
    })
    .catch(function (err) {
      console.error("[DATA.JSON FOUT — controleer op komma's/syntax]:", err);
    });
})();

// Centrale synchronisatie van data.json over alle pagina's en apparaten
(function syncObservationsAcrossSite() {
  const DATA_URL = "data.json";
  let cachedObservations = null;

  function normalizeObservations(raw) {
    const list = Array.isArray(raw)
      ? raw
      : Array.isArray(raw && raw.observations)
        ? raw.observations
        : [];

    return list.map(function (item, index) {
      return {
        index: index,
        code: "OBS-" + String(index + 1).padStart(2, "0"),
        day: (item && item.day) || "",
        time: (item && item.time) || "",
        text: (item && (item.text || item.title || item.note)) || ""
      };
    });
  }

  function applyObservationsToDom(observations) {
    if (!Array.isArray(observations) || !observations.length) return;

    window.STREET_OBSERVATIONS = observations;

    // 1. Vul expliciete velden als die op de pagina aanwezig zijn
    const dayEls = Array.from(document.querySelectorAll("[data-obs-day], .obs-day, .observation-day"));
    const timeEls = Array.from(document.querySelectorAll("[data-obs-time], .obs-time, .observation-time"));
    const textEls = Array.from(document.querySelectorAll("[data-obs-text], .obs-text, .observation-text"));

    dayEls.forEach(function (el, i) {
      const obs = observations[i % observations.length];
      if (obs.day) el.textContent = obs.day;
    });

    timeEls.forEach(function (el, i) {
      const obs = observations[i % observations.length];
      if (obs.time) el.textContent = obs.time;
    });

    textEls.forEach(function (el, i) {
      const obs = observations[i % observations.length];
      if (obs.text) el.textContent = obs.text;
    });

    // 2. Vul observatiekaarten / items als ze geen aparte subvelden hebben
    const cards = Array.from(
      document.querySelectorAll(".observation-card, .obs-card, .obs-entry, [data-observation]")
    );

    cards.forEach(function (card, i) {
      if (card.closest(".flashlight-back-link") || card.closest(".tv-unit")) return;
      const obs = observations[i % observations.length];
      const hasSubfields = card.querySelector("[data-obs-text], .obs-text, .observation-text");
      if (hasSubfields) return;

      const heading = card.querySelector("h1, h2, h3, h4, strong, .title");
      const meta = card.querySelector("time, small, .meta, .timestamp");
      const body = card.querySelector("p, .body, .copy");

      if (heading && obs.text) {
        heading.textContent = obs.text;
      }
      if (meta && (obs.day || obs.time)) {
        meta.textContent = [obs.day, obs.time].filter(Boolean).join(" · ");
      }
      if (body && obs.text && !heading) {
        body.textContent = obs.text;
      }
    });

    document.dispatchEvent(
      new CustomEvent("street-observations-synced", {
        detail: { observations: observations }
      })
    );
  }

  function fetchAndSync() {
    fetch(DATA_URL, { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) {
          throw new Error("HTTP " + res.status + " bij laden van " + DATA_URL);
        }
        return res.json();
      })
      .then(function (json) {
        cachedObservations = normalizeObservations(json);
        applyObservationsToDom(cachedObservations);
      })
      .catch(function (err) {
        console.error("[SYNC FOUT — controleer data.json op geldige JSON/komma's]:", err);
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", fetchAndSync);
  } else {
    fetchAndSync();
  }

  const observer = new MutationObserver(function () {
    if (cachedObservations && cachedObservations.length) {
      applyObservationsToDom(cachedObservations);
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });
})();
