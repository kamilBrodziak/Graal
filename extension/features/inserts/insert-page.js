// An insert's page (#/insert/<id>): someone else's insert – its photos, description and files, the game it's for,
// where you are with it, its filament or price. Built from components: <g-insert-page> (<g-insert-about>,
// <g-insert-files>); what the Inserts pages share is inserts-data.js.
import { load } from "../../core/ui/component/component.js";
import { iv } from "./inserts-data.js";

await load(new URL("./components/insertPage/insertPage.js", import.meta.url));

export const page = {
  tag: "g-insert-page",
  open({ params }) {
    iv.id = params.id;
  },
};
