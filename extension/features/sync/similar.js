// @ts-check
// Matching titles loosely: a listing to a model, a folder to a model. Pure, no requests – the publish page script
// loads it on the sites (through models/published.js), so it stays free of labels and network code.
import { norm } from "../../core/search.js";

/** Loose title similarity (0..1) used to pair listings and folders. */
export function similarity(a, b) {
  const words = (s) =>
    new Set(
      // accents dropped like search does ("Wsiąść do pociągu" -> wsiasc do pociagu), so Polish titles keep their words
      norm(String(s).replace(/ł/gi, "l"))
        .split(" ")
        .filter(
          (w) =>
            w.length > 1 &&
            !["insert", "organizer", "organiser", "board", "game", "all", "in", "the", "of"].includes(w),
        ),
    );
  const A = words(a);
  const B = words(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / Math.min(A.size, B.size);
}

export function bestMatch(title, candidates, key = (c) => c.title, min = 0.6) {
  let best = null;
  let score = 0;
  for (const c of candidates) {
    const s = similarity(title, key(c));
    if (s > score) (best = c), (score = s);
  }
  return score >= min ? best : null;
}
