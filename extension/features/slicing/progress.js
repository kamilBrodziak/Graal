// How far slicing is, for the buttons, the errors and what runs with it (slicing.js, script.js, features/presets).
import { reactive } from "../../core/vendor/reactivity.js";

/** The script is a Windows one. */
export const canSlice = /win/i.test(navigator.userAgentData?.platform || navigator.platform || "");

/**
 * running; doing: "presets" (reading them), "update" (writing your 3MFs), else slicing; done of all, `now` being sliced; slow: Chrome doesn't say how busy the computer is (fewer at once); stop: asked to stop; waiting: "start" (Chrome wants another click to open the script) or
 * "keep" (it asks whether to keep the file) or "save" / "paste" (where to save it; its path is copied); problem: why the last run ended early; ids: the models it was about;
 * rev: bumped as figures come in
 */
export const sl = reactive({
  running: false,
  doing: "",
  done: 0,
  all: 0,
  now: 0,
  slow: false,
  stop: false,
  waiting: "",
  problem: "",
  ids: [],
  rev: 0,
});
