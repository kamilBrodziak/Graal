// The fill panel (fill.html, an iframe on a sale portal's page: ../page/teach.js puts it there after
// ../page/fill-mode.js): <g-sell-fill-panel> in the app's language, on the fill the app started (chrome.storage
// `portalFill`, fill-data.js).
import { load, setLanguage } from "../../../core/ui/component/component.js";
import { fp, init } from "./fill-data.js";

const { portalFill } = await chrome.storage.local.get("portalFill");
setLanguage(portalFill?.lang || "en");
await load(new URL("../components/sellFillPanel/sellFillPanel.js", import.meta.url));
document.body.append(document.createElement("g-sell-fill-panel"));
if (!(await init())) fp.none = true;
