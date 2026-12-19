// This playground only filters the sample cards in the document.
const library = document.querySelector(".library");
const filters = library.querySelector(".filters");
const search = library.querySelector("input");
const strip = library.querySelector(".examples");
const empty = library.querySelector(".no-clips");
const cards = [...strip.querySelectorAll(".clip")];
let filter = "";

function update() {
  const term = search.value.trim().toLowerCase();
  let count = 0;
  for (const button of filters.children) {
    button.setAttribute("aria-pressed", String(filter === button.dataset.filter));
  }
  for (const card of cards) {
    const tags = card.dataset.tags.split(" ");
    const text = card.textContent.toLowerCase();
    card.hidden = (filter && !tags.includes(filter)) || !text.includes(term);
    if (!card.hidden) count++;
  }
  empty.hidden = count > 0;
  strip.scrollLeft = 0;
}
filters.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  filter = button.dataset.filter;
  update();
});
search.addEventListener("input", update);
empty.querySelector("button").addEventListener("click", () => {
  filter = search.value = "";
  update();
  search.focus();
});
search.parentElement.hidden = filters.hidden = false;
update();

// Let the native player reuse its own range requests. Only warm nearby demos,
// and keep the poster visible until the original playback threshold is reached.
if ("IntersectionObserver" in window && !navigator.connection?.saveData) {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const waiting = new Set();
  let loading = null;

  // Concurrent downloads can starve the demo already playing on a slow link.
  // A manual play or seek still starts immediately.
  function warmNext() {
    if (loading || reduceMotion.matches || document.hidden || !waiting.size) return;
    const [clip] = waiting;
    waiting.delete(clip);
    nearby.unobserve(clip);
    loading = clip;
    function release(event) {
      if (event.type === "progress" && (!clip.buffered.length ||
          clip.buffered.end(0) < clip.duration - 0.05)) return;
      for (const name of events) clip.removeEventListener(name, release);
      loading = null;
      warmNext();
    }
    const events = ["progress", "suspend", "ended", "error", "abort"];
    for (const name of events) clip.addEventListener(name, release);
    clip.preload = "auto";
  }
  const nearby = new IntersectionObserver(entries => {
    for (const { target: clip, isIntersecting } of entries) {
      if (isIntersecting) waiting.add(clip);
      else waiting.delete(clip);
    }
    warmNext();
  }, { rootMargin: "0px 0px 1000px 0px" });
  document.addEventListener("visibilitychange", warmNext);
  reduceMotion.addEventListener("change", warmNext);
  const observer = new IntersectionObserver(entries => {
    for (const { target: clip, intersectionRatio } of entries) {
      if (intersectionRatio < 0.65 || reduceMotion.matches || document.hidden) continue;
      observer.unobserve(clip);
      if (clip.paused && !clip.currentTime && !document.fullscreenElement)
        clip.play().catch(() => {}); // Manual playback stays available.
    }
  }, { threshold: 0.65 });
  for (const clip of document.querySelectorAll(".scene video")) {
    nearby.observe(clip);
    observer.observe(clip);
    for (const event of ["play", "seeking", "pointerdown", "keydown"])
      clip.addEventListener(event, e => {
        // A swipe across the inline video isn't a manual play request.
        if (e.type === "pointerdown" && !clip.controls) return;
        waiting.delete(clip);
        nearby.unobserve(clip);
        observer.unobserve(clip);
      }, { once: true });
  }
}
