// Showing a setting that Find a setting (components/findBox) or a check found: scroll to it and highlight it briefly.

/** Scroll to an element and play the 1 s highlight. */
export function flash(el) {
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  el.classList.remove("flash");
  void el.offsetWidth; // restart the animation when the same element is found twice in a row
  el.classList.add("flash");
  setTimeout(() => el.classList.remove("flash"), 1300);
}
