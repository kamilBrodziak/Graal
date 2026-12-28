// Sell offer template page (#/templates/sell): what your offers on sale portals say – sections of rich text with a
// Polish version and a portal's own, the offer types each is for, the titles per type, the portals' text style, the
// inputs filled in on each offer – with a made-up offer of each type as it writes it. The section template page
// opened on the sell kind (template-data.js, kinds.js).
import { load } from "../../core/ui/component/component.js";
import { openTemplate } from "./template-data.js";

await load(new URL("./components/sectionTemplatePage/sectionTemplatePage.js", import.meta.url));

export const page = {
  tag: "g-section-template-page",
  open() {
    openTemplate("sell");
  },
};
