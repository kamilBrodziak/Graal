// The site profile editor: pick on the page where this shop shows each value (products, bundles, the order's
// values), in layouts tried in order (fallbacks for pages that look different). Rules: ../profiles.js; the page
// side builds them from your picks (../page/shop.js: pickEl, itemRule, memberRule, fieldRule, applyLayout).
// It's drawn by <g-profile-editor> (../components/profileEditor): a compact table of the values, and a test of the
// layout on this page that runs again after every pick.
import { readWithProfile, newProfile, newLayout, excludedBy } from "../profiles.js";
import { reactive, markRaw } from "../../../core/vendor/reactivity.js";
import { load } from "../../../core/ui/component/component.js";
import { send } from "./bridge.js";
import { exclusions } from "./exclusions.js";

const EDITOR = new URL("../components/profileEditor/profileEditor.js", import.meta.url);

/** The product's values (key, and whether one has to be picked); `local` only when the panel has a second language. */
export const ITEM_KEYS = ["name", "price", "qty", "tax", "local", "variant", "bundleName", "second"];
export const MEMBER_KEYS = ["m1", "m2"];
export const ORDER_KEYS = ["total", "shipping", "tax", "discount", "date"];

/** A layout as plain data (the page script and readWithProfile get copies, not the editor's reactive one). */
const plain = (x) => JSON.parse(JSON.stringify(x));

export async function editProfile(
  { host, langs, read, headings, forgetHeading, addHeading, $main, profileOf, saveProfile, deleteProfile, onDone },
  startAt = 0,
) {
  await load(EDITOR);
  const prof = structuredClone(profileOf() || newProfile(host));
  const ed = reactive({
    host,
    lang: langs[0]?.label || "",
    prof,
    li: Math.min(startAt, prof.layouts.length - 1),
    picks: {}, // per layout id: { key: { token, text }, … } (picked in this session)
    msg: "", // "" | a label key (pickName, pickPrice, clickOnPage) | { error }
    picking: "",
    tested: null,
    confirmDelete: false,
    existing: Boolean(profileOf()),
    exclusions: null,
    hooks: null,
  });
  const layout = () => ed.prof.layouts[ed.li];
  const picksOf = () => (ed.picks[layout().id] ??= {});

  // the page as read without what's left out (capture.js readPage)
  let page = await read(prof);
  async function test() {
    const l = plain(layout());
    const exclude = excludedBy(plain(ed.prof));
    ed.tested = markRaw(readWithProfile(await send("applyLayout", { ...l, exclude }), l, page.snap, page.base));
  }
  const readAgain = async () => ((page = await read(plain(ed.prof))), test());
  ed.exclusions = exclusions({
    blocks: () => plain(ed.prof.exclude || []),
    setBlocks: (list) => ((ed.prof.exclude = list), readAgain()),
    headings,
    forgetHeading: async (h) => (await forgetHeading(h), readAgain()),
    addHeading: async (text) => (await addHeading(text), readAgain()),
  });

  async function itemPicked() {
    const l = layout();
    const pk = picksOf();
    const tok = Object.fromEntries(ITEM_KEYS.map((k) => [k, pk[k]?.token]).filter(([, v]) => v));
    if (!(tok.name && tok.price) && !l.item.container) return (ed.msg = tok.name ? "pickPrice" : "pickName");
    const fresh = !!(tok.name && tok.price);
    const r = await send("itemRule", { ...tok, container: fresh ? null : l.item.container });
    if (r?.error) return (ed.msg = { error: r.error });
    const members = l.item.members;
    // a new block: parts saved for the old one are dropped unless picked again
    l.item = fresh ? { ...r, ...(members ? { members } : {}) } : { ...l.item, ...r };
    ed.msg = "";
  }

  async function memberPicked() {
    const l = layout();
    const pk = picksOf();
    const r = await send("memberRule", { first: pk.m1?.token, second: pk.m2?.token, container: l.item.container });
    if (r?.error) return (ed.msg = { error: r.error });
    l.item.members = r;
    ed.msg = "";
  }

  async function fieldPicked(f) {
    const res = await send("fieldRule", { token: picksOf()[`f:${f}`].token });
    if (res?.error) ed.msg = { error: res.error };
    else (layout().fields[f] = res), (ed.msg = "");
  }

  /** key: an item key, m1 / m2, or f:<order field>. Click it on the page (Esc cancels), then the layout is tested. */
  async function pick(key) {
    ed.msg = "clickOnPage";
    ed.picking = key;
    const r = await send("pickEl");
    ed.picking = "";
    if (!r) return (ed.msg = "");
    picksOf()[key] = r;
    if (key.startsWith("f:")) await fieldPicked(key.slice(2));
    else if (MEMBER_KEYS.includes(key)) await memberPicked();
    else await itemPicked();
    await test();
  }

  async function forget(key) {
    const l = layout();
    const pk = picksOf();
    delete pk[key];
    if (key.startsWith("f:")) delete l.fields[key.slice(2)];
    else if (key === "m1") delete l.item.members;
    else if (!MEMBER_KEYS.includes(key)) {
      delete l.item[key];
      delete l.item[`${key}Sample`];
      if (key === "name" || key === "price")
        for (const k of ["container", "name", "price", "nameSample", "priceSample"]) delete l.item[k];
    }
    await test();
  }

  ed.hooks = markRaw({
    pick,
    forget,
    // ↻: the page may have changed
    test: readAgain,
    selectLayout: (k) => ((ed.li = k), test()),
    addLayout: () => (
      ed.prof.layouts.push(newLayout(ed.prof.layouts.length + 1)), (ed.li = ed.prof.layouts.length - 1), test()
    ),
    moveEarlier: () => {
      const ls = ed.prof.layouts;
      ls.splice(ed.li - 1, 0, ls.splice(ed.li, 1)[0]);
      ed.li--;
    },
    removeLayout: () => (ed.prof.layouts.splice(ed.li, 1), (ed.li = 0), test()),
    save: async () => {
      ed.prof.updated = new Date().toISOString();
      await saveProfile(plain(ed.prof));
      onDone();
    },
    remove: async () => {
      if (!ed.confirmDelete) return (ed.confirmDelete = true);
      await deleteProfile();
      onDone();
    },
    cancel: () => (send("outline", null), onDone()),
  });
  $main.replaceChildren(Object.assign(document.createElement("g-profile-editor"), { ed }));
  await test();
}
