// The card reader's panel (cards.html, an iframe on a game's Card Sets page on BGG: ../page/cards.js puts it there):
// <g-cards-panel> in the app's language, on the reading the app started (chrome.storage `cardRead`, cards-data.js).
import { load, setLanguage } from "../../../core/ui/component/component.js";
import { init } from "./cards-data.js";

const { cardRead } = await chrome.storage.local.get("cardRead");
setLanguage(cardRead?.lang || "en");
await load(new URL("../components/cardsPanel/cardsPanel.js", import.meta.url));
document.body.append(document.createElement("g-cards-panel"));
await init();
