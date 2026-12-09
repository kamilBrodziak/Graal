// Templates (#/templates): what an offer or a listing is written from – a tile for the description template (your
// models' listings: #/templates/model) and one for the sell offer template (#/templates/sell). Built from
// components: <g-templates-page>.
import { load } from "../../core/ui/component/component.js";

await load(new URL("./components/templatesPage/templatesPage.js", import.meta.url));

export const page = { tag: "g-templates-page" };
