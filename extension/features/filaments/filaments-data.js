// The filaments in Settings › Materials and the ones a model or an insert was printed with: what their components
// share. SpoolmanDB (https://github.com/Donkie/SpoolmanDB, MIT: filaments people collected, without prices) is
// downloaded whole when you open the search, and searched here: what you type isn't sent anywhere.
import { markRaw, reactive, toRaw } from "../../core/vendor/reactivity.js";
import { fetchTimeout } from "../../core/net.js";
import { newId } from "../../core/id.js";
import { busy } from "../../core/async.js";
import { state } from "../../app/state.js";
import { rs } from "../../app/reactive-state.js";
import { persist } from "../settings/settings-data.js";
import { picksOf, productsOf, sameKey } from "./filaments.js";

export const SPOOLMAN_DB = "https://donkie.github.io/SpoolmanDB/filaments.json";

// the search in Settings: open, its text, SpoolmanDB's products (kept while the app is open)
export const fl = reactive({ adding: false, q: "", products: null, loading: false, error: "" });

export const myFilaments = () => rs.settings.filaments;
/** Settings › Materials' preferred brand: suggested and listed first. */
export const myBrand = () => rs.settings.filamentBrand || "";

/** The search opens, with a text in it. */
export function openSearch(q = "") {
  fl.adding = true;
  fl.q = q;
  loadProducts();
}

export async function loadProducts() {
  if (fl.products || fl.loading) return;
  fl.error = "";
  await busy(fl, "loading", async () => {
    try {
      const res = await fetchTimeout(SPOOLMAN_DB, {}, 60000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      fl.products = markRaw(productsOf(await res.json()));
    } catch (e) {
      fl.error = e.message;
    }
  });
}

/** The one of yours a product is, or undefined. */
export const mineOf = (p) => myFilaments().find((f) => sameKey(f) === sameKey(p));

/** A filament joins yours, at the price the last one of its brand and material has. */
export function addFilament(p) {
  if (mineOf(p)) return;
  const like = (f) => sameKey({ ...f, name: "" }) === sameKey({ ...p, name: "" });
  const price = myFilaments().findLast((f) => like(f) && f.price)?.price ?? null;
  myFilaments().push({
    id: newId("fl"),
    brand: p.brand,
    material: p.material,
    name: p.name,
    colors: [...p.colors],
    density: p.density ?? null,
    price,
  });
  persist();
}

export function dropFilament(f) {
  const list = myFilaments();
  list.splice(
    list.findIndex((x) => x.id === f.id),
    1,
  );
  persist();
}

/** How many models and other people's inserts were printed with it. */
export const usesOf = (f) =>
  [...state.models, ...Object.values(toRaw(state.inserts)?.inserts || {})].filter((x) =>
    picksOf(x).some((p) => p.id === f.id),
  ).length;
