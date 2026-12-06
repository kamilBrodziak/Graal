// The helper panel inside Printables / MakerWorld / the forum. It knows which page it's on:
// - edit page: finds the model, prepares the update (only new / changed files) and fills the form
// - new page: the job prepared by Publish, or a list of the models not on this site yet to pick from
// - any other page (opened from the "MG" launcher): your models on this site with Edit buttons, and on the
//   forum topic "Find my posts" to link posts to models
// It never presses the site's Publish / Update / Wyślij button; page/main.js records your click on it.
// Drawn by <g-publish-panel> (components/publishPanel); its state and actions are panel-data.js.
import { load, setLanguage } from "../../core/ui/component/component.js";
import { pp, start, tell } from "./panel-data.js";

document.getElementById("site").textContent = pp.siteName;
document.getElementById("close").onclick = () => tell("close");
let minimized = false;
document.getElementById("min").onclick = () => {
  minimized = !minimized;
  tell("resize", { minimized });
};

const $main = document.getElementById("main");
const { gamesIndex } = await chrome.storage.local.get("gamesIndex");
setLanguage(gamesIndex?.uiLanguage || "en");
await load(new URL("./components/publishPanel/publishPanel.js", import.meta.url));
$main.replaceChildren(document.createElement("g-publish-panel"));
start().catch((e) => Object.assign(pp, { view: "failed", error: e.message }));
