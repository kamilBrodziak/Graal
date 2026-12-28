// The template of a year's summary (Stats › Posts) at #/templates/year: the section template page opened on its kind
// (template-data.js, kinds.js; what it's filled with: features/posts/scope.js).
import { load } from "../../core/ui/component/component.js";
import { openTemplate } from "./template-data.js";

await load(new URL("./components/sectionTemplatePage/sectionTemplatePage.js", import.meta.url));

export const page = {
  tag: "g-section-template-page",
  open() {
    openTemplate("year");
  },
};
