// List post template page (#/templates/list): the template for several offers in one post (the forum's sale topic, a
// Facebook group) – a line per offer still for sale with its price and links to every portal it's listed on –
// with the intro and the texts every offer shares. The sell template page's components, opened for the list kind
// (sell-template-data.js `sp.kind`, template/kinds.js).
import { load } from "../../core/ui/component/component.js";
import { openSellTemplate } from "./sell-template-data.js";

await load(new URL("./components/sellTemplatePage/sellTemplatePage.js", import.meta.url));

export const page = {
  tag: "g-sell-template-page",
  open() {
    openSellTemplate(undefined, "list");
  },
};
