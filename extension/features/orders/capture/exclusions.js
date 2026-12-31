// What a shop's pages show that isn't the order (other people's picks, your other orders): blocks you clicked, kept
// in the site's profile (../profiles.js `exclude`), and headings taught as "skip what's under it" (your rules,
// rules/orders.json). Used by the capture panel (⊘ Exclude…) and by the site profile editor, which lists them all;
// drawn by <g-exclusions> (../components/exclusions). The page side: ../page/shop.js excludeRule, outline.
import { reactive, markRaw } from "../../../core/vendor/reactivity.js";
import { send } from "./bridge.js";

/**
 * @param {{ blocks: () => any[], setBlocks: (list: any[]) => any, headings: () => { phrase: string, everywhere: boolean }[],
 *   forgetHeading: (h: any) => any, addHeading?: (text: string) => any }} from
 */
export function exclusions({ blocks, setBlocks, headings, forgetHeading, addHeading }) {
  const ex = reactive({
    /** what's excluded: [{ key, name, block?, heading? }] */
    list: [],
    /** clicking on the page now */
    picking: false,
    /** the block picked, outlined on the page until you exclude it: { token, up, max, sel, label, heading } */
    found: null,
    /** the row whose block isn't on this page */
    missing: "",
    hooks: null,
  });
  const refresh = () => {
    ex.list = [
      ...blocks().map((b) => ({ key: `b:${b.sel}`, name: b.label || b.sel, block: b })),
      ...headings().map((h) => ({ key: `h:${h.phrase}:${h.everywhere}`, name: h.phrase, heading: h })),
    ];
  };
  async function measure(up) {
    const r = await send("excludeRule", { token: ex.found.token, up });
    if (r) Object.assign(ex.found, r);
  }
  const stop = () => {
    ex.found = null;
    ex.picking = false;
    return send("outline", null);
  };
  ex.hooks = markRaw({
    /** ⊘: click something on the page; the block with everything like it is outlined */
    pick: async () => {
      ex.missing = "";
      ex.found = null;
      ex.picking = true;
      const r = await send("pickEl");
      ex.picking = false;
      if (!r) return;
      ex.found = { token: r.token, up: null, max: 0, sel: "", label: r.text.split("\n")[0].slice(0, 60), heading: "" };
      await measure(null);
    },
    wider: () => measure(ex.found.up + 1),
    narrower: () => measure(ex.found.up - 1),
    accept: async () => {
      const { sel, label } = ex.found;
      await stop();
      if (sel && !blocks().some((b) => b.sel === sel)) await setBlocks([...blocks(), { sel, label }]);
      refresh();
    },
    /** the heading instead: what's under it is skipped wherever it is on the page */
    acceptHeading: async () => {
      const { heading } = ex.found;
      await stop();
      await addHeading?.(heading);
      refresh();
    },
    cancel: stop,
    refresh,
    /** ⌖: outline it on the page for a moment */
    locate: async (row) => {
      const at = row.block ? { sel: row.block.sel } : { text: row.heading.phrase };
      const n = await send("outline", { ...at, briefly: true });
      ex.missing = n ? "" : row.key;
    },
    remove: async (row) => {
      if (row.block) await setBlocks(blocks().filter((b) => b.sel !== row.block.sel));
      else await forgetHeading(row.heading);
      ex.missing = "";
      refresh();
    },
  });
  refresh();
  return ex;
}
