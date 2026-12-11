// Putting an offer up on a sale portal: injected before page/teach.js (core/messages.js PAGE_SCRIPTS.fill), which
// then opens the fill panel (../fill/fill.html) instead of the teaching one. Everything else – finding the taught
// fields, filling them, never pressing the form's final button – is teach.js's.
globalThis.__mgSellPanel = "fill";
