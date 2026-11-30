// The site profile editor: pick on the page where this shop shows each value (products, bundles, the order's
// values), in layouts tried in order (fallbacks for pages that look different). Rules: ../profiles.js; the page
// side builds them from your picks (../page/shop.js: pickEl, itemRule, memberRule, fieldRule, applyLayout).
import { readWithProfile, newProfile, newLayout, FIELDS } from "../profiles.js";
import { send } from "./bridge.js";
import { el, fmt } from "./ui.js";

export function editProfile(
  { host, langs, snap, base, $main, profileOf, saveProfile, deleteProfile, onDone },
  startAt = 0,
) {
  const prof = structuredClone(profileOf() || newProfile(host));
  let li = Math.min(startAt, prof.layouts.length - 1);
  const picks = {}; // per layout id: { name: { token, text }, … } (picked in this session)
  let msg = "";
  let tested = null;
  let confirmDelete = false;
  const lang = langs[0];
  const ITEM = [
    ["name", "Product name", "required"],
    ["price", "Unit price", "required – or the “1 × 84,50 zł” line"],
    ["qty", "Quantity", "optional"],
    ["tax", "Tax on top (per product)", "optional"],
    ...(lang ? [["local", `Name in ${lang.label}`, "optional – when the page shows it"]] : []),
    ["variant", "Variant", "optional – language, edition… (“Polish, Sundrop”)"],
    ["bundleName", "Bundle name", "optional – when the bundle's name isn't the product name"],
    ["second", "Another product's name", "optional – only with several products: shows how they repeat"],
  ];
  const MEMBERS = [
    ["m1", "A product inside a bundle", "optional"],
    ["m2", "Another product in that bundle", "optional – shows how they repeat"],
  ];
  const ORDER = [
    ["total", "Total paid"],
    ["shipping", "Shipping"],
    ["tax", "Tax (whole order, on top)"],
    ["discount", "Discount"],
    ["date", "Order date"],
  ];
  const short = (t) =>
    t
      ? String(t).split(/\n+/)[0].length > 60
        ? `${String(t).split(/\n+/)[0].slice(0, 60)}…`
        : String(t).split(/\n+/)[0]
      : "";

  async function itemPicked(layout, pk) {
    const tok = Object.fromEntries(ITEM.map(([k]) => [k, pk[k]?.token]).filter(([, v]) => v));
    if (!(tok.name && tok.price) && !layout.item.container)
      return (msg = tok.name ? "Now pick its price." : "Now pick the product's name.");
    const fresh = !!(tok.name && tok.price);
    const r = await send("itemRule", { ...tok, container: fresh ? null : layout.item.container });
    if (r?.error) return (msg = r.error);
    const members = layout.item.members;
    // a new block: parts saved for the old one are dropped unless picked again
    layout.item = fresh ? { ...r, ...(members ? { members } : {}) } : { ...layout.item, ...r };
    msg = "";
  }
  async function memberPicked(layout, pk) {
    const r = await send("memberRule", {
      first: pk.m1?.token,
      second: pk.m2?.token,
      container: layout.item.container,
    });
    if (r?.error) return (msg = r.error);
    layout.item.members = r;
    msg = "";
  }

  function row(label, hint, shown, onPick, onClear) {
    return el(
      "div",
      { className: "prow" },
      el(
        "div",
        { className: "plbl" },
        el("strong", { textContent: label }),
        el("span", { className: "muted", textContent: ` ${hint}` }),
      ),
      el("div", {
        className: `pval ${shown ? "" : "muted"}`,
        textContent: shown ? `“${short(shown)}”` : "not picked",
        title: shown || "",
      }),
      el("button", {
        className: "pk",
        type: "button",
        title: "Click, then click it on the page (Esc cancels)",
        textContent: "⌖",
        onclick: onPick,
      }),
      el("button", {
        className: "x",
        type: "button",
        title: "Forget it",
        textContent: "×",
        disabled: !shown,
        onclick: onClear,
      }),
    );
  }

  function paint() {
    const layout = prof.layouts[li];
    const pk = (picks[layout.id] ??= {});
    const pickInto = (key, after) => async () => {
      msg = "Click the value on the page…";
      paint();
      const r = await send("pickEl");
      if (!r) return (msg = ""), paint();
      pk[key] = r;
      await after();
      paint();
    };
    const itemShown = (k) => pk[k]?.text || (k === "second" ? "" : layout.item[`${k}Sample`]) || "";
    const itemRows = ITEM.map(([k, label, hint]) =>
      row(
        label,
        hint,
        itemShown(k),
        pickInto(k, () => itemPicked(layout, pk)),
        () => {
          delete pk[k];
          delete layout.item[k];
          delete layout.item[`${k}Sample`];
          if (k === "name" || k === "price")
            delete layout.item.container,
              delete layout.item.name,
              delete layout.item.price,
              delete layout.item.nameSample,
              delete layout.item.priceSample;
          paint();
        },
      ),
    );
    const memberRows = MEMBERS.map(([k, label, hint]) =>
      row(
        label,
        hint,
        pk[k]?.text || (k === "m1" ? layout.item.members?.sample : ""),
        pickInto(k, () => memberPicked(layout, pk)),
        () => {
          delete pk[k];
          if (k === "m1") delete layout.item.members;
          paint();
        },
      ),
    );
    const orderRows = ORDER.map(([f, label]) => {
      const r = layout.fields[f];
      return row(
        label,
        r?.label ? `· after “${short(r.label)}”` : "",
        r?.sample || "",
        pickInto(`f:${f}`, async () => {
          const res = await send("fieldRule", { token: pk[`f:${f}`].token });
          if (res?.error) msg = res.error;
          else (layout.fields[f] = res), (msg = "");
        }),
        () => (delete layout.fields[f], delete pk[`f:${f}`], paint()),
      );
    });

    const tabs = el(
      "div",
      { className: "ptabs" },
      prof.layouts.map((x, k) =>
        el("button", {
          type: "button",
          className: `ptab ${k === li ? "on" : ""}`,
          textContent: x.name,
          onclick: () => ((li = k), (tested = null), paint()),
        }),
      ),
      el("button", {
        type: "button",
        className: "ptab add",
        title: "Another layout of this site's order pages: tried when the ones before it find no products",
        textContent: "＋ fallback layout",
        onclick: () => (
          prof.layouts.push(newLayout(prof.layouts.length + 1)),
          (li = prof.layouts.length - 1),
          (tested = null),
          paint()
        ),
      }),
    );
    const layoutHead = el(
      "div",
      { className: "lhead" },
      el("input", {
        type: "text",
        value: layout.name,
        title: "This layout's name",
        oninput: (e) => (layout.name = e.target.value),
      }),
      li > 0
        ? el("button", {
            className: "b ghost",
            type: "button",
            title: "Try it earlier",
            textContent: "↑ earlier",
            onclick: () => (prof.layouts.splice(li - 1, 0, prof.layouts.splice(li, 1)[0]), li--, paint()),
          })
        : null,
      prof.layouts.length > 1
        ? el("button", {
            className: "b ghost",
            type: "button",
            textContent: "Remove layout",
            onclick: () => (prof.layouts.splice(li, 1), (li = 0), paint()),
          })
        : null,
    );
    const testBox = tested
      ? el(
          "div",
          { className: "ptest" },
          el("strong", {
            textContent: tested.found
              ? `Found ${tested.order.items.length} product${tested.order.items.length === 1 ? "" : "s"}${tested.used.products === "profile" ? "" : " (by the default reader)"}`
              : "This layout finds nothing on this page",
          }),
          tested.order.items.map((it) =>
            el("div", {
              textContent: `• ${it.qty > 1 ? `${it.qty} × ` : ""}${it.name} – ${fmt(it.price, it.currency)}${it.tax ? ` + ${fmt(it.tax)} tax` : ""}${it.local ? ` · ${it.local}` : ""}${it.variant ? ` · variant: ${it.variant}` : ""}${it.bundle ? ` · bundle${it.bundleName ? ` “${it.bundleName}”` : ""} of ${it.members.length}` : ""}`,
            }),
          ),
          el("div", {
            className: "muted",
            textContent: FIELDS.map(
              (f) =>
                `${f}: ${f === "date" ? tested.order.date || "–" : tested.order.summary[f] ? fmt(tested.order.summary[f].amount) : "–"} (${tested.used[f]})`,
            ).join(" · "),
          }),
        )
      : null;
    $main.replaceChildren(
      el("h2", {}, `Site profile · ${host}`),
      el("p", {
        className: "muted",
        textContent:
          "Pick where this site shows each value: click ⌖, then click the value on the page. What you don't pick is read as before. Layouts are tried in order – add a fallback when some order pages look different.",
      }),
      el(
        "label",
        { className: "f" },
        "Profile name",
        el("input", { type: "text", value: prof.name, oninput: (e) => (prof.name = e.target.value) }),
      ),
      tabs,
      layoutHead,
      el("div", { className: "psec" }, el("div", { className: "sec-h", textContent: "Products" }), itemRows),
      el("div", { className: "psec" }, el("div", { className: "sec-h", textContent: "Bundles" }), memberRows),
      el("div", { className: "psec" }, el("div", { className: "sec-h", textContent: "The order" }), orderRows),
      msg ? el("div", { className: "warn", textContent: msg }) : null,
      testBox,
      el(
        "div",
        { className: "foot" },
        el("button", {
          className: "b ghost",
          type: "button",
          textContent: "Test this layout",
          onclick: async () => (
            (tested = readWithProfile(await send("applyLayout", layout), layout, snap, base)), paint()
          ),
        }),
        profileOf()
          ? el("button", {
              className: "b ghost danger",
              type: "button",
              textContent: confirmDelete ? "Click again to delete" : "Delete profile",
              onclick: async () => {
                if (!confirmDelete) return (confirmDelete = true), paint();
                await deleteProfile();
                onDone();
              },
            })
          : null,
        el("span", { className: "grow" }),
        el("button", { className: "b ghost", type: "button", textContent: "Cancel", onclick: () => onDone() }),
        el("button", {
          className: "b",
          type: "button",
          textContent: "Save profile",
          onclick: async () => {
            prof.updated = new Date().toISOString();
            await saveProfile(prof);
            onDone();
          },
        }),
      ),
    );
  }
  paint();
}
