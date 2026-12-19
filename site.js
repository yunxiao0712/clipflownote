// Apply the preferred appearance before CSS loads, including on a deep link.
(() => {
  const root = document.documentElement;
  const key = "clipflow.appearance";
  const offline = location.protocol === "file:";
  const valid = value => value === "light" || value === "dark";
  let preference, stored;

  function readTheme() {
    const carried = new URL(location.href).searchParams.get("theme");
    try { stored = localStorage.getItem(key); } catch { stored = null; }
    // Some browsers isolate local files or block storage entirely.
    preference = valid(stored) && !(offline && valid(carried)) ? stored : carried;
  }

  function carryTheme() {
    if (!valid(preference) || (!offline && stored === preference)) return;
    const url = new URL(location.href);
    url.searchParams.set("theme", preference);
    if (url.href !== location.href) {
      try { history.replaceState(history.state, "", url); } catch { /* Local file restrictions */ }
    }
    // Keep fragments, external URLs and the App Store download links intact.
    for (const link of document.querySelectorAll("a[data-page-link]")) {
      const params = new URLSearchParams(link.search);
      params.set("theme", preference);
      link.search = params;
    }
  }

  function applyTheme() {
    const theme = preference === "dark" ? "dark" : "light";
    root.dataset.theme = theme;
    const button = document.querySelector(".theme");
    if (!button) return;
    const label = theme === "dark" ? button.dataset.light : button.dataset.dark;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.hidden = false;
    carryTheme();
    for (const image of document.querySelectorAll("img[data-themed][src]")) {
      const src = image.getAttribute("src");
      const next = src.replace(/-(light|dark)(?=\.|-demo)/, "-" + theme);
      if (next !== src) image.setAttribute("src", next);
    }
  }
  readTheme();
  applyTheme();
  window.addEventListener("storage", event => {
    if (!offline && (event.key === key || event.key === null)) {
      stored = preference = event.newValue;
      applyTheme();
    }
  });
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    readTheme();
    applyTheme();
  });

  root.classList.add("scripted");
  document.addEventListener("DOMContentLoaded", () => {
    // file: previews need explicit filenames instead of a directory listing.
    if (offline) {
      for (const link of document.querySelectorAll("a[data-page-link]")) {
        if (link.pathname.endsWith("/")) link.pathname += "index.html";
      }
    }
    document.querySelector(".theme").addEventListener("click", () => {
      preference = root.dataset.theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(key, preference);
        stored = localStorage.getItem(key);
      } catch { stored = null; }
      applyTheme();
    });
    applyTheme();
  });

  // Autoplay, scrolling and seeking must never reveal the touch controls.
  // Only an explicit tap (or keyboard activation) opens the overlay.
  let openOverlay;
  function inlineControls(video, template) {
    const frame = video.parentElement;
    const fragment = template.content.cloneNode(true);
    const reveal = fragment.querySelector(".video-reveal");
    const bar = fragment.querySelector(".video-controls");
    const toggle = bar.querySelector(".video-toggle");
    const seek = bar.querySelector("input");
    const time = bar.querySelector("span");
    const expand = bar.querySelector(".video-expand");
    bar.id = frame.closest(".scene,.lesson").id + "-controls";
    reveal.setAttribute("aria-controls", bar.id);
    let timer;
    function hide() {
      clearTimeout(timer);
      bar.hidden = true;
      reveal.setAttribute("aria-expanded", "false");
      if (openOverlay?.video === video) openOverlay = null;
    }
    function dismissLater() {
      clearTimeout(timer);
      if (!bar.hidden) timer = setTimeout(hide, 3000);
    }
    reveal.addEventListener("click", event => {
      if (!bar.hidden) return hide();
      openOverlay?.hide();
      openOverlay = { video, frame, hide };
      bar.hidden = false;
      reveal.setAttribute("aria-expanded", "true");
      // Keyboard and assistive technology users need time to reach the buttons.
      if (event.detail) dismissLater();
    });
    frame.addEventListener("keydown", event => {
      clearTimeout(timer);
      if (event.key === "Escape" && !bar.hidden) {
        hide();
        reveal.focus({ preventScroll: true });
      }
    });
    // Don't close the controls mid-scrub.
    bar.addEventListener("pointerdown", () => clearTimeout(timer));
    bar.addEventListener("pointerup", dismissLater);
    bar.addEventListener("pointercancel", dismissLater);
    function updateAction() {
      const action = video.ended ? "replay" : video.paused ? "play" : "pause";
      toggle.dataset.action = action;
      toggle.setAttribute("aria-label", toggle.dataset[action]);
    }
    function togglePlayback() {
      if (video.paused || video.ended) video.play().catch(updateAction);
      else video.pause();
    }
    function clock(seconds) {
      return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
    }
    function updateTime() {
      if (!Number.isFinite(video.duration)) return;
      seek.disabled = false;
      seek.max = video.duration;
      seek.value = video.currentTime;
      time.textContent = clock(video.currentTime) + " / " + clock(video.duration);
      seek.setAttribute("aria-valuetext", time.textContent);
    }
    toggle.addEventListener("click", togglePlayback);
    seek.addEventListener("input", () => { video.currentTime = seek.valueAsNumber; });
    for (const event of ["play", "pause", "ended", "seeking"]) video.addEventListener(event, updateAction);
    for (const event of ["durationchange", "timeupdate"]) video.addEventListener(event, updateTime);
    // Use the system player only when the viewer explicitly requests full screen.
    if (video.webkitEnterFullscreen || (document.fullscreenEnabled && video.requestFullscreen)) {
      const enable = () => { expand.hidden = false; };
      if (video.readyState) enable();
      else video.addEventListener("loadedmetadata", enable, { once: true });
      expand.addEventListener("click", () => {
        hide();
        if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
        else video.requestFullscreen().catch(() => { expand.hidden = true; });
      });
      video.addEventListener("fullscreenchange", () => {
        video.controls = document.fullscreenElement === video;
      });
    }
    updateAction();
    updateTime();
    video.after(fragment);
    video.controls = false;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const videos = [...document.querySelectorAll("video")];
    const touch = matchMedia("(pointer: coarse), (hover: none)").matches;
    const template = document.getElementById("touch-controls");
    if (touch && template) {
      document.addEventListener("click", event => {
        if (openOverlay && !openOverlay.frame.contains(event.target)) openOverlay.hide();
      }, true);
    }
    const visible = "IntersectionObserver" in window && new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) continue;
        entry.target.pause();
        if (openOverlay?.video === entry.target) openOverlay.hide();
      }
    });
    for (const video of videos) {
      if (visible) visible.observe(video);
      video.addEventListener("play", () => {
        for (const other of videos) if (other !== video) other.pause();
      });
      const steps = video.closest(".player")?.querySelector("figcaption");
      if (!steps?.matches("figcaption")) continue;
      if (touch && template) inlineControls(video, template);
      steps.hidden = false;
      const buttons = steps.querySelectorAll("button");
      for (const step of buttons) {
        step.addEventListener("click", () => {
          video.pause();
          video.preload = "auto";
          video.currentTime = Number(step.dataset.time);
        });
      }
      video.addEventListener("timeupdate", () => {
        for (const step of buttons) {
          const active = Math.abs(video.currentTime - Number(step.dataset.time)) < 0.26;
          step.setAttribute("aria-pressed", String(active));
        }
      });
    }
    const menu = document.querySelector(".menu");
    const sections = document.querySelector(".sections");
    const setMenu = open => {
      menu.setAttribute("aria-expanded", String(open));
      sections.classList.toggle("visible", open);
    };
    menu.hidden = false;
    menu.addEventListener("click", () => {
      const open = menu.getAttribute("aria-expanded") !== "true";
      setMenu(open);
      if (open) sections.querySelector("a").focus();
    });
    document.addEventListener("click", event => {
      if (!menu.contains(event.target)) setMenu(false);
    });
    document.addEventListener("focusin", event => {
      if (!sections.contains(event.target) && !menu.contains(event.target)) setMenu(false);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && sections.classList.contains("visible")) {
        setMenu(false);
        menu.focus();
      }
    });
    const header = document.querySelector("header");
    const language = document.querySelector(".locale");
    function localizeAnchor() {
      language.hash = document.getElementById(location.hash.slice(1)) ? location.hash : "";
    }
    localizeAnchor();
    window.addEventListener("hashchange", localizeAnchor);

    const links = [...document.querySelectorAll(".contents a")];
    const chapters = [...document.querySelectorAll(".policy section")];
    const prompt = document.querySelector("#stats-prompt");
    // Reserve space for both sticky rows when following a link or focusing a control.
    // The same prompt can also be reopened in the footer, where it is not sticky.
    let stickyHeight;
    function measureRows() {
      const navHeight = header.getBoundingClientRect().height;
      const statsHeight = prompt.matches("main > aside") ? prompt.getBoundingClientRect().height : 0;
      root.style.setProperty("--nav-height", navHeight + "px");
      root.style.setProperty("--stats-height", statsHeight + "px");
      stickyHeight = navHeight + statsHeight;
      onScroll();
    }
    let current;
    function onScroll() {
      header.classList.toggle("scrolled", scrollY > 16);
      if (!chapters.length) return;
      let index = 0;
      chapters.forEach((chapter, i) => {
        if (chapter.getBoundingClientRect().top <= stickyHeight + 55) index = i;
      });
      if (innerHeight + scrollY >= root.scrollHeight - 2) index = chapters.length - 1;
      if (current !== links[index]) {
        current?.removeAttribute("aria-current");
        current = links[index];
        current.setAttribute("aria-current", "location");
      }
    }
    measureRows();
    const rows = new ResizeObserver(measureRows);
    rows.observe(header);
    rows.observe(prompt);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
  });
})();
