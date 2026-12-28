// List post template page (#/templates/list): several offers in one post (the forum's sale topic, a Facebook group) –
// an item per offer still for sale with its price and links to the portals it's listed on – with the intro and the
// texts every offer shares. The section template page opened on the list kind (template-data.js, kinds.js).
import { load } from "../../core/ui/component/component.js";
import { openTemplate } from "./template-data.js";

await load(new URL("./components/sectionTemplatePage/sectionTemplatePage.js", import.meta.url));

export const page = {
  tag: "g-section-template-page",
  open() {
    openTemplate("list");
  },
};
