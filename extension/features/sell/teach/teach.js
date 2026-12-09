// The teaching panel (teach.html, an iframe on a sale portal's page: ../page/teach.js puts it there): <g-sell-teach-panel>
// in the app's language, on the teaching the app started (chrome.storage `portalTeach`, teach-data.js).
import { load, setLanguage } from "../../../core/ui/component/component.js";
import { tp, init } from "./teach-data.js";

const { portalTeach } = await chrome.storage.local.get("portalTeach");
setLanguage(portalTeach?.lang || "en");
await load(new URL("../components/sellTeachPanel/sellTeachPanel.js", import.meta.url));
document.body.append(document.createElement("g-sell-teach-panel"));
if (!(await init())) tp.none = true;
