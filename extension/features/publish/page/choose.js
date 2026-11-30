// Publish page script · Questions and dropdowns: radio groups, selects, custom menus, the category path level by level.
// Loaded before main.js (see its header); shares globalThis.__mgPublish.
(() => {
  const MG = (globalThis.__mgPublish ||= {});
  const { CLICKABLE, CONTROL, LABELISH, flash, insidePanel, norm, setNativeValue, sleep, visible } = MG;

  /** Smallest visible element whose text matches. */
  function findByText(re, scope = document, selector = CLICKABLE, maxLen = 160) {
    let best = null;
    for (const el of scope.querySelectorAll(selector)) {
      if (!visible(el) || insidePanel(el)) continue;
      const t = norm(el.textContent);
      if (!t || t.length > maxLen || !re.test(t)) continue;
      if (!best || best.contains(el)) best = el;
    }
    return best;
  }

  /** The question: a short label-like text, or a control whose placeholder / aria label matches. */
  function findQuestion(qre) {
    // the upload form first, so a "Categories" link in the site's header doesn't win
    const scopes = [...new Set([...document.querySelectorAll("form, main, [role=main]"), document])];
    for (const scope of scopes) {
      const text = findByText(qre, scope, LABELISH, 60);
      if (text && !text.closest("header, nav")) return text;
      for (const el of scope.querySelectorAll(CONTROL)) {
        if (!visible(el) || insidePanel(el)) continue;
        const d = [
          el.getAttribute("placeholder"),
          el.getAttribute("aria-label"),
          el.name,
          el.id,
          el.getAttribute("data-testid"),
        ]
          .filter(Boolean)
          .join(" ");
        if (qre.test(d)) return el;
      }
    }
    return null;
  }

  /** The dropdown/control that belongs to a question label (the label itself when it's a control). */
  function controlNear(q) {
    if (q.matches(CONTROL)) return q;
    if (q.tagName === "LABEL" && q.htmlFor) {
      const c = document.getElementById(q.htmlFor);
      if (c) return c;
    }
    let p = q;
    for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
      const c = [...p.querySelectorAll(CONTROL)].find((el) => visible(el) && !q.contains(el) && !insidePanel(el));
      if (c) return c;
    }
    return null;
  }

  function press(el) {
    // the rule, in code: whatever a step matched, the site's final Publish / Submit / Wyślij is never pressed
    if (MG.finalButton(el))
      throw new Error(`MyGrail doesn't press the site's "${MG.finalButton(el).textContent.trim()}" button`);
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
      const Ev = type.startsWith("pointer") ? PointerEvent : MouseEvent;
      el.dispatchEvent(new Ev(type, { bubbles: true, cancelable: true, view: window }));
    }
    el.click();
    el.focus?.();
  }

  /** The checkbox / radio an option element stands for (inside it, its label's input, or itself). */
  function inputOf(el) {
    if (!el) return null;
    if (el.matches?.('input[type="radio"], input[type="checkbox"]')) return el;
    const inside = el.querySelector?.('input[type="radio"], input[type="checkbox"]');
    if (inside) return inside;
    const lab = el.closest?.("label");
    if (lab?.htmlFor) return document.getElementById(lab.htmlFor);
    return lab?.querySelector('input[type="radio"], input[type="checkbox"]') || null;
  }

  const isChosen = (el) => {
    const inp = inputOf(el);
    if (inp) return inp.checked;
    const r = el.closest?.('[role="radio"], [role="checkbox"], [role="option"], [role="switch"]') || el;
    return r.getAttribute?.("aria-checked") === "true" || r.getAttribute?.("aria-selected") === "true";
  };

  function clickEl(el) {
    press(inputOf(el) || el);
    flash(el);
  }

  function setSelect(s, opt) {
    s.value = opt.value;
    s.dispatchEvent(new Event("input", { bubbles: true }));
    s.dispatchEvent(new Event("change", { bubbles: true }));
    flash(s);
  }

  function selectNative(re, scope = document) {
    for (const s of scope.querySelectorAll("select")) {
      const opt = [...s.options].find((o) => re.test(norm(o.textContent)));
      if (opt) {
        setSelect(s, opt);
        return true;
      }
    }
    return false;
  }

  /** What labels a <select>: label / aria / name, plus short texts just before it (without its options). */
  function selectLabel(s) {
    const bits = [s.getAttribute("aria-label"), s.name, s.id, s.getAttribute("data-testid")];
    if (s.id) bits.push(document.querySelector(`label[for="${CSS.escape(s.id)}"]`)?.textContent);
    const lab = s.closest("label");
    if (lab)
      bits.push(
        [...lab.childNodes]
          .filter((n) => n !== s && !n.contains?.(s))
          .map((n) => n.textContent)
          .join(" "),
      );
    let p = s;
    for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
      let sib = p.previousElementSibling;
      for (let j = 0; j < 2 && sib; j++, sib = sib.previousElementSibling) {
        const t = norm(sib.textContent);
        if (t && t.length < 80) bits.push(t);
      }
    }
    return bits.filter(Boolean).join(" | ");
  }

  const pageSelects = () =>
    [...document.querySelectorAll("select")].filter((s) => !insidePanel(s) && (visible(s) || visible(s.parentElement)));
  const optionText = (o) => norm(o.textContent);
  const loosen = (src) => new RegExp(src.replace(/^\^(\\W\*)?/, "").replace(/\$$/, ""), "i");

  /**
   * Native dropdowns first: a <select> labelled like the question, with the answer among its options
   * (or under a `parents` option that brings up a second dropdown). Returns a result, or null when no
   * dropdown matches the question.
   */
  async function chooseInSelect({ question, answer, parents, label }) {
    if (!question) return null;
    const qre = loosen(question);
    const are = new RegExp(answer, "i");
    const aLoose = loosen(answer);
    const find = (sels) => {
      for (const s of sels) {
        const opt =
          [...s.options].find((o) => are.test(optionText(o))) || [...s.options].find((o) => aLoose.test(optionText(o)));
        if (opt) return { s, opt };
      }
      return null;
    };
    const labelled = pageSelects().filter((s) => qre.test(selectLabel(s)));
    if (!labelled.length) return null;
    let hit = find(labelled);
    if (!hit && parents) {
      const pre = new RegExp(parents, "i");
      for (const s of labelled) {
        const p = [...s.options].find((o) => pre.test(optionText(o)));
        if (!p) continue;
        if (s.value !== p.value) setSelect(s, p);
        await sleep(700);
        hit = find(pageSelects()); // the sub-category dropdown appears after the parent is chosen
        break;
      }
    }
    if (!hit) {
      const opts = [...labelled[0].options].map(optionText).filter(Boolean).slice(0, 15);
      return {
        ok: false,
        detail: `${label}: the dropdown has no matching option – please choose it manually. Options: ${opts.join(", ")}`,
      };
    }
    if (hit.s.value === hit.opt.value)
      return { ok: true, detail: `${label}: "${optionText(hit.opt)}" already selected` };
    setSelect(hit.s, hit.opt);
    return { ok: true, detail: `${label}: selected "${optionText(hit.opt)}"` };
  }

  /** A text box that belongs to a question label (quick-search fields). */
  function textInputNear(q) {
    if (q.matches?.('input:not([type]), input[type="text"], input[type="search"]')) return q;
    let p = q;
    for (let i = 0; i < 5 && p; i++, p = p.parentElement) {
      const box = [
        ...p.querySelectorAll('input:not([type]), input[type="text"], input[type="search"], [role="combobox"] input'),
      ].find((el) => visible(el) && !insidePanel(el));
      if (box) return box;
    }
    return null;
  }

  /** Type like a person (key events + input per character), for search fields that ignore a pasted value. */
  async function typeInto(el, text) {
    el.focus();
    setNativeValue(el, "");
    let v = "";
    for (const ch of text) {
      v += ch;
      el.dispatchEvent(new KeyboardEvent("keydown", { key: ch, bubbles: true }));
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
      el.dispatchEvent(new InputEvent("input", { bubbles: true, data: ch, inputType: "insertText" }));
      el.dispatchEvent(new KeyboardEvent("keyup", { key: ch, bubbles: true }));
      await sleep(45);
    }
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /** A search result matching re: the smallest short visible element, not the question or the box itself. */
  function resultFor(re, exclude, seenBefore = null) {
    let best = null;
    for (const el of document.querySelectorAll(CLICKABLE)) {
      if (!visible(el) || insidePanel(el) || exclude.some((x) => x && (el === x || el.contains(x)))) continue;
      if (seenBefore?.has(el)) continue; // was on screen before the list opened: a tag chip, not an option
      const t = norm(el.textContent);
      if (!t || t.length > 80 || !re.test(t)) continue;
      if (!best || best.contains(el)) best = el;
    }
    return best;
  }

  /** Short visible option-like texts, for the "not found" report. */
  function visibleOptions() {
    const els = document.querySelectorAll(
      '[role="option"], [role="menuitem"], [role="treeitem"], [role="listbox"] li, ul li, option',
    );
    const out = [];
    for (const el of els) {
      const t = norm(el.textContent);
      if (t && t.length < 40 && (el.tagName === "OPTION" || visible(el)) && !insidePanel(el) && !out.includes(t))
        out.push(t);
      if (out.length >= 12) break;
    }
    return out;
  }

  /**
   * Choose `answer` for `question`. Tries a native dropdown labelled like the question first. Otherwise
   * finds the question text, then the answer inside its block (radios, checkboxes, buttons), or opens the
   * custom dropdown next to it and picks the answer from the list (which may render anywhere on the page).
   * Never un-ticks: an answer that's already chosen is left alone.
   * `parents`: regex for a parent entry to pick first when the answer sits in a submenu.
   * `search`: text to type into the dropdown's search box when the answer isn't listed.
   */
  async function choose(args) {
    const { question, answer, open, label, parents, search } = args;
    const viaSelect = await chooseInSelect(args);
    if (viaSelect) return viaSelect;
    const qre = question ? new RegExp(question, "i") : null;
    const are = new RegExp(answer, "i");
    if (!qre && selectNative(are)) return { ok: true, detail: `${label}: selected` };
    let scope = document;
    let q = null;
    if (qre) {
      q = findQuestion(qre);
      if (!q) {
        const sels = pageSelects().map((s) => `"${selectLabel(s).slice(0, 40)}"`);
        return {
          ok: false,
          detail: `${label}: no "${label}" field on this page (is the right step open?)${sels.length ? `. Dropdowns seen: ${sels.slice(0, 6).join(", ")}` : ""}`,
        };
      }
      // radio-style: climb until the block also contains the answer
      let p = q;
      for (let i = 0; i < 6 && p; i++, p = p.parentElement) {
        if (p !== q && findByText(are, p)) {
          scope = p;
          break;
        }
      }
      if (scope !== document && selectNative(are, scope)) return { ok: true, detail: `${label}: selected` };
      // quick-search field (MakerWorld's category): the answer already showing next to it means it's set
      if (search && scope !== document)
        return {
          ok: true,
          detail: `${label}: "${norm(findByText(are, scope)?.textContent || "").slice(0, 40)}" already selected`,
        };
      if (scope === document && search) {
        const box = textInputNear(q);
        if (box) {
          press(box);
          await typeInto(box, search);
          let hit = null;
          for (let t = 0; t < 16 && !hit; t++) {
            await sleep(250);
            hit = resultFor(are, [q, box]) || resultFor(loosen(answer), [q, box]);
          }
          if (hit) {
            clickEl(hit);
            return {
              ok: true,
              detail: `${label}: searched "${search}", picked "${norm(hit.textContent).slice(0, 40)}" – please double-check`,
            };
          }
          const seen = visibleOptions();
          return {
            ok: false,
            detail: `${label}: typed "${search}" but no matching result – please choose it manually${seen.length ? `. Results seen: ${seen.join(", ")}` : ""}`,
          };
        }
      }
      if (scope === document) {
        // dropdown: open the control next to the question
        const c = controlNear(q);
        if (c?.tagName === "SELECT") {
          if (selectNative(are, c.parentElement)) return { ok: true, detail: `${label}: selected` };
          return { ok: false, detail: `${label}: no matching option in the list – please choose it manually` };
        }
        // already showing the answer (custom dropdown with it selected)
        if (c && are.test(norm(c.textContent || c.value || "")))
          return { ok: true, detail: `${label}: "${norm(c.textContent || c.value).slice(0, 40)}" already selected` };
        clickEl(c || q);
        await sleep(400);
      }
    }
    if (open) {
      const opener = findByText(new RegExp(open, "i"));
      if (opener) {
        clickEl(opener);
        await sleep(350);
      }
    }
    let a = findByText(are, scope);
    if (a && scope !== document && isChosen(a))
      return { ok: true, detail: `${label}: "${norm(a.textContent).slice(0, 40)}" already selected` };
    if (!a && parents) {
      const par = findByText(new RegExp(parents, "i"));
      if (par) {
        clickEl(par);
        await sleep(400);
        a = findByText(are, scope);
      }
    }
    if (!a && search) {
      const box = document.activeElement?.matches?.("input")
        ? document.activeElement
        : q && controlNear(q)?.matches?.("input")
          ? controlNear(q)
          : null;
      if (box) {
        setNativeValue(box, search);
        await sleep(600);
        a = findByText(are, scope);
      }
    }
    if (!a || (q && (a === q || a.contains(q)))) {
      const seen = visibleOptions();
      return {
        ok: false,
        detail: `${label}: option not found – please choose it manually${seen.length ? `. Options seen: ${seen.join(", ")}` : ""}`,
      };
    }
    if (isChosen(a)) return { ok: true, detail: `${label}: "${norm(a.textContent).slice(0, 40)}" already selected` };
    clickEl(a);
    return { ok: true, detail: `${label}: clicked "${norm(a.textContent).slice(0, 40)}" – please double-check` };
  }

  async function chooseChain({ steps, label }) {
    for (const s of steps) {
      const el = findByText(new RegExp(s, "i"));
      if (!el) return { ok: false, detail: `${label}: "${s}" not found – please choose it manually` };
      clickEl(el);
      await sleep(400);
    }
    return { ok: true, detail: `${label}: done – please double-check` };
  }

  /** Smallest element containing both a and b. */
  function commonBlock(a, b) {
    let p = a;
    while (p && !p.contains(b)) p = p.parentElement;
    return p || document.body;
  }

  function closeDropdown(ctl) {
    for (const t of [ctl, document.activeElement, document.body].filter(Boolean)) {
      t.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true }),
      );
    }
    ctl?.blur?.();
  }

  /** What a custom select / autocomplete currently shows as its value. */
  const shownValue = (ctl, block) =>
    norm([ctl.value, ctl.matches?.("input") ? "" : ctl.textContent].filter(Boolean).join(" ")) ||
    norm(block.querySelector('[class*="chip" i], [class*="tag" i], [class*="selected" i]')?.textContent || "");

  /**
   * Pick a value in custom selects / quick searches, level by level (Printables: main category, then
   * sub-category; MakerWorld: one quick search). For each level: find the label, its control (label[for],
   * or the nearest control), skip it when it already shows the answer, else open it (or type `search`
   * into it), wait for the options and click the match. Only the field's own block counts as "already
   * set", and an opened list is always closed again. A level whose answer also matches `final` ends
   * the path (e.g. "Board games" offered directly at the first level).
   */
  async function pickPath({ label, levels, search, final }) {
    const finalRe = final ? new RegExp(final, "i") : null;
    const done = [];
    for (const [i, lv] of levels.entries()) {
      const qre = new RegExp(lv.question, "i");
      const are = new RegExp(lv.answer, "i");
      const q = findQuestion(qre);
      if (!q) {
        if (i > 0 && done.length) break; // no sub-level shown: the first pick was enough
        return { ok: false, detail: `${label}: no "${lv.name || label}" field on this page (is the right step open?)` };
      }
      const ctl = controlNear(q);
      if (!ctl)
        return { ok: false, detail: `${label}: found "${norm(q.textContent).slice(0, 40)}" but no field next to it` };
      if (ctl.tagName === "SELECT") {
        const opt =
          [...ctl.options].find((o) => are.test(optionText(o))) ||
          [...ctl.options].find((o) => loosen(lv.answer).test(optionText(o)));
        if (!opt)
          return {
            ok: false,
            detail: `${label}: no "${lv.name || lv.answer}" option. Options: ${[...ctl.options].map(optionText).filter(Boolean).slice(0, 15).join(", ")}`,
          };
        if (ctl.value !== opt.value) {
          setSelect(ctl, opt);
          await sleep(700); // a sub-level may appear
          done.push(optionText(opt));
        } else done.push(`${optionText(opt)} (already)`);
        if (finalRe?.test(optionText(opt))) break;
        continue;
      }
      const block = commonBlock(q, ctl);
      const now = shownValue(ctl, block);
      if (now && (are.test(now) || loosen(lv.answer).test(now))) {
        done.push(`${now.slice(0, 40)} (already)`);
        if (finalRe?.test(now)) break;
        continue;
      }
      const typing = search && ctl.matches?.('input:not([type]), input[type="text"], input[type="search"]');
      // options only count when they showed up after opening (tag chips with the same words don't)
      const seenBefore = new Set([...document.querySelectorAll(CLICKABLE)].filter(visible));
      press(ctl);
      if (typing) await typeInto(ctl, search);
      let hit = null;
      for (let t = 0; t < 20 && !hit; t++) {
        await sleep(250);
        hit =
          resultFor(are, [q, ctl], seenBefore) || (t > 4 ? resultFor(loosen(lv.answer), [q, ctl], seenBefore) : null);
        if (hit?.closest("header, nav")) hit = null;
      }
      if (!hit) {
        const seen = visibleOptions();
        closeDropdown(ctl);
        return {
          ok: false,
          detail: `${label}: no "${lv.name || lv.answer}" option${seen.length ? `. Options seen: ${seen.join(", ")}` : ""} – please choose it manually`,
        };
      }
      const picked = norm(hit.textContent).slice(0, 40);
      clickEl(hit);
      await sleep(600);
      if (document.contains(hit) && visible(hit) && hit !== ctl) closeDropdown(ctl); // the list stayed open
      done.push(picked);
      if (finalRe?.test(picked)) break;
    }
    return { ok: true, detail: `${label}: ${done.join(" › ")} – please double-check` };
  }

  Object.assign(MG, {
    findByText,
    findQuestion,
    controlNear,
    press,
    inputOf,
    isChosen,
    clickEl,
    setSelect,
    selectNative,
    selectLabel,
    pageSelects,
    optionText,
    loosen,
    chooseInSelect,
    textInputNear,
    typeInto,
    resultFor,
    visibleOptions,
    choose,
    chooseChain,
    commonBlock,
    closeDropdown,
    shownValue,
    pickPath,
  });
})();
