// The window that turns the rich editor on for a forum (recognise.html: background.js opens it after reading the page
// you right-clicked, `forumRecognise` in chrome.storage): <g-forum-recognise> in the app's language.
import { load, setLanguage } from "../../../core/ui/component/component.js";

const { appFeatures } = await chrome.storage.local.get("appFeatures");
setLanguage(appFeatures?.lang || "en");
await load(new URL("../components/forumRecognise/forumRecognise.js", import.meta.url));
document.body.append(document.createElement("g-forum-recognise"));
