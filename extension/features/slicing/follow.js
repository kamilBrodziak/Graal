// Slicing turned on or off (Settings › Features): your models' filament follows. Off: estimates again; on: what your slicer
// said, for the 3MFs that haven't changed since. The figures are kept both ways (models/analysis.js), so most only change
// places; a model without them has its files read. What Slice found is never removed.
import { toRaw } from "../../core/vendor/reactivity.js";
import { toast } from "../../core/ui/dom.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";
import { permissionOf } from "../../core/data/store.js";
import { state, saveModel } from "../../app/state.js";
import { featuresOf } from "../../app/features.js";
import { bumpData } from "../../app/reactive-state.js";
import { densityOf } from "../filaments/filaments.js";
import { switchFigures } from "../models/analysis.js";
import { savedQuietly } from "../models/model-data.js";
import { sl } from "./progress.js";
import { apply, held, pageHas } from "./slicing.js";

const labels = await moduleLabels(import.meta.url);

let turn = 0;

export async function followSlicing() {
  const mine = ++turn;
  const on = featuresOf(state.settings).slicing;
  if (!on) sl.stop = true; // (what's being sliced is finished)
  const toRead = [];
  for (const { id } of [...state.models]) {
    if (mine !== turn) return;
    const model = held(id);
    const did = switchFigures(model, on, densityOf(state.settings.filaments, model));
    if (did === "read") toRead.push(id);
    if (did === "changed") await (pageHas(id) ? savedQuietly() : saveModel(toRaw(model), { touch: false }));
  }
  bumpData();
  if (!toRead.length) return;
  // a folder Chrome wants a click for: asked right after the switch; otherwise the model's page does it when it's opened
  const root = state.modelsRoot;
  if (root && (await permissionOf(root, navigator.userActivation?.isActive).catch(() => "")) !== "granted") return;
  if (mine !== turn) return;
  toast(format(on ? labels.reading : labels.estimating, { n: toRead.length }));
  for (const id of toRead) {
    if (mine !== turn) return;
    await apply(id, {}).catch((err) => console.warn("Graal: filament again", id, err));
    bumpData();
  }
}
