// Sell template page (#/templates/sell): the template your offers on sale portals are written from – titles per offer
// type, variables, sections, each portal's text style and titles, translations, versions – with a preview of made-up
// offers on each portal. Built from components (components/, docs/component-framework.md): <g-sell-template-page> and
// the components it uses; what they share is sell-template-data.js.
import { load } from "../../core/ui/component/component.js";
import { openSellTemplate } from "./sell-template-data.js";

await load(new URL("./components/sellTemplatePage/sellTemplatePage.js", import.meta.url));

export const page = {
  tag: "g-sell-template-page",
  open() {
    openSellTemplate(undefined, "sell");
  },
};
