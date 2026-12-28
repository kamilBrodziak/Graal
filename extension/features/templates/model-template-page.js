// Model template page (#/templates/model): the model template – sections of rich text with variables, repeats and
// conditions, a site's own version of a section, the titles, the inputs filled in on each model – with one of your
// models as it writes it. The section template page (components/sectionTemplatePage) opened on the model kind; what
// its components share is template-data.js.
import { load } from "../../core/ui/component/component.js";
import { openTemplate } from "./template-data.js";

await load(new URL("./components/sectionTemplatePage/sectionTemplatePage.js", import.meta.url));

export const page = {
  tag: "g-section-template-page",
  open() {
    openTemplate("model");
  },
};
