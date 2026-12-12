// The rich editor (editor.html, an iframe in a forum's page: ../page/editor.js puts it there): <g-forum-editor> in the
// app's language (chrome.storage `appFeatures`, written by the app), on the text of the forum's box it replaces.
import { load, setLanguage } from "../../../core/ui/component/component.js";
import { fe, init } from "./editor-data.js";

const { appFeatures } = await chrome.storage.local.get("appFeatures");
setLanguage(appFeatures?.lang || "en");
await load(new URL("../components/forumEditor/forumEditor.js", import.meta.url));
if (!(await init())) fe.none = true;
document.body.append(document.createElement("g-forum-editor"));
