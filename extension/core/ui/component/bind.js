// Templates of components · binding: a plan (template.js) -> DOM, patched in place on every render. Each plan node
// becomes a "block": { nodes() -> its DOM nodes in order, update(scope), drop(dom) }. Elements are built once and
// their bindings re-applied when a value changes; a g:if chain swaps its branch only when another one wins (the
// same branch is patched, so inputs keep focus and text); g:for reuses rows by key and moves them.
import { evaluate, textOf, valueOf } from './template.js';

const SVG = 'http://www.w3.org/2000/svg';
// set as properties, compared with the element's live value (what you typed / ticked stays until the data changes)
const LIVE = new Set(['value', 'checked', 'selected', 'indeterminate']);
const PROPS = new Set(['disabled', 'hidden', 'open', 'multiple', 'readOnly', 'required']);
// a component's attributes that stay attributes (the rest are its props: template.js propName)
const ATTR = /^(class|style|id|title|hidden|slot|role|data-.*|aria-.*)$/;

/**
 * Builds a plan's DOM for a component. scope: { vm, locals } (locals: g:for names, null at the top).
 * -> a block; put block.nodes() in the shadow root.
 */
export function instantiate(plan, scope) {
    return frag(plan, scope);
}

function build(node, scope) {
    switch (node.k) {
        case 'text': {
            const t = document.createTextNode(node.value);
            return { nodes: () => [t], update() {}, drop: dom => dom && t.remove() };
        }
        case 'tpl': {
            const t = document.createTextNode(textOf(node.parts, scope));
            return {
                nodes: () => [t],
                update(s) {
                    const v = textOf(node.parts, s);
                    if (t.data !== v) t.data = v;
                },
                drop: dom => dom && t.remove(),
            };
        }
        case 'frag':
            return frag(node.kids, scope);
        case 'el':
            return element(node, scope);
        case 'if':
            return chain(node, scope);
        case 'for':
            return each(node, scope);
    }
    throw new Error(`unknown plan node ${node.k}`);
}

function frag(kids, scope) {
    const blocks = kids.map(k => build(k, scope));
    return {
        nodes: () => blocks.flatMap(b => b.nodes()),
        update: s => blocks.forEach(b => b.update(s)),
        drop: dom => blocks.forEach(b => b.drop(dom)),
    };
}

function element(node, scope) {
    const { vm } = scope;
    const el = node.svg ? document.createElementNS(SVG, node.tag) : document.createElement(node.tag);
    for (const [name, value] of node.attrs)
        if (node.comp && !ATTR.test(name)) el[name] = value;
        else el.setAttribute(name, value);
    let cur = scope;
    for (const { type, expr } of node.events)
        el.addEventListener(type, e => {
            const fn = expr.path.length === 1 && !(cur.locals && expr.path[0] in cur.locals) ? vm[expr.path[0]] : evaluate(expr, cur);
            if (typeof fn !== 'function') throw new Error(`<${vm.localName}>: on${type}={${expr.path.join('.')}} isn't a method`);
            return fn.call(vm, e, cur.locals);
        });
    const kids = frag(node.kids, scope);
    el.append(...kids.nodes());
    const last = new Map();
    const classes = { set: new Set() };
    const apply = s => {
        for (const b of node.binds) {
            const v = valueOf(b.parts, s);
            if (LIVE.has(b.name) && !node.comp) {
                if (b.name === 'value') {
                    const t = v == null ? '' : String(v);
                    if (el.value !== t) el.value = t;
                } else if (el[b.name] !== !!v) el[b.name] = !!v;
                continue;
            }
            // a child component's prop: only a value that changed (an accessor prop's setter runs once per change)
            if (last.has(b.name) && last.get(b.name) === v && (typeof v !== 'object' || (node.comp && !ATTR.test(b.name)))) continue;
            last.set(b.name, v);
            set(el, node, b.name, v, classes);
        }
    };
    // g:focus / g:select: when its value turns true (or the element appears with it true), once the batch of renders
    // is done (a microtask: the element is in the page and drawn)
    let focused = false;
    const focus = s => {
        if (!node.focus) return;
        const on = !node.focus.expr || !!evaluate(node.focus.expr, s);
        if (on && !focused)
            queueMicrotask(() => {
                if (!el.isConnected) return;
                el.focus();
                if (node.focus.select) el.select?.();
            });
        focused = on;
    };
    // g:html: markup the app made itself (only <g-rich-text>'s template: structure.test.js)
    let html;
    const markup = s => {
        if (!node.html) return;
        const h = evaluate(node.html, s);
        const t = h == null ? '' : String(h);
        if (t !== html) el.innerHTML = html = t;
    };
    apply(scope);
    markup(scope);
    focus(scope);
    if (node.ref) vm.refs[node.ref] = el;
    return {
        nodes: () => [el],
        update(s) {
            cur = s;
            kids.update(s);
            apply(s);
            markup(s);
            focus(s);
        },
        drop(dom) {
            if (dom) detach(el);
            kids.drop(false);
            if (node.ref && vm.refs[node.ref] === el) delete vm.refs[node.ref];
        },
    };
}

/** Takes a node out of the DOM (not el.remove(): a component may not have Element's own methods… define() checks). */
const detach = n => n.parentNode?.removeChild(n);

/** One binding's value onto the element. */
function set(el, node, name, v, classes) {
    if (name === 'class') {
        const want = new Set(classNames(v));
        for (const c of classes.set) if (!want.has(c)) el.classList.remove(c);
        for (const c of want) if (!classes.set.has(c)) el.classList.add(c);
        classes.set = want;
    } else if (name === 'style') {
        if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) k.includes('-') ? el.style.setProperty(k, x == null ? '' : String(x)) : (el.style[k] = x == null ? '' : x);
        else el.style.cssText = v == null || v === false ? '' : String(v);
    } else if (node.comp && !ATTR.test(name)) el[name] = v;
    else if (!node.svg && PROPS.has(name)) el[name] = !!v;
    else if (name.startsWith('data-')) {
        const k = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        if (v == null || v === false) delete el.dataset[k];
        else el.dataset[k] = String(v);
    } else if (v == null || v === false) el.removeAttribute(name);
    else el.setAttribute(name, v === true ? '' : String(v));
}

/** class={…}: a string, { name: on }, or an array of those. */
function classNames(v) {
    if (!v) return [];
    if (typeof v === 'string') return v.split(/\s+/).filter(Boolean);
    if (Array.isArray(v)) return v.flatMap(classNames);
    return Object.keys(v).filter(k => v[k]);
}

/** Moves nodes before `ref` (in its parent). */
const insert = (nodes, ref) => nodes.forEach(n => ref.parentNode.insertBefore(n, ref));

function chain(node, scope) {
    const anchor = document.createComment('if');
    const pick = s => node.branches.findIndex(b => !b.expr || evaluate(b.expr, s));
    let cur = pick(scope);
    let block = cur >= 0 ? build(node.branches[cur].node, scope) : null;
    return {
        nodes: () => [...(block ? block.nodes() : []), anchor],
        update(s) {
            const i = pick(s);
            if (i === cur) return block?.update(s);
            block?.drop(true);
            cur = i;
            block = i >= 0 ? build(node.branches[i].node, s) : null;
            if (block) insert(block.nodes(), anchor);
        },
        drop(dom) {
            block?.drop(dom);
            if (dom) anchor.remove();
        },
    };
}

const items = v => (v == null ? [] : Array.isArray(v) ? v : [...v]);

function each(node, scope) {
    const anchor = document.createComment('each');
    /** key -> { block, scope } */
    let rows = new Map();
    let order = [];
    const sync = s => {
        const next = new Map();
        const keys = [];
        items(evaluate(node.list, s)).forEach((x, i) => {
            const locals = Object.create(s.locals || null);
            locals[node.item] = x;
            if (node.index) locals[node.index] = i;
            let key = evaluate(node.key, { vm: s.vm, locals });
            if (next.has(key)) {
                console.warn(`<${s.vm.localName}>: g:for key ${String(key)} twice`);
                key = `${String(key)}\u0000${i}`;
            }
            const row = rows.get(key);
            if (row) {
                row.scope.locals[node.item] = x;
                if (node.index) row.scope.locals[node.index] = i;
                row.block.update(row.scope);
                next.set(key, row);
            } else {
                const rs = { vm: s.vm, locals };
                next.set(key, { block: build(node.node, rs), scope: rs });
            }
            keys.push(key);
        });
        for (const [k, row] of rows) if (!next.has(k)) row.block.drop(true);
        rows = next;
        order = keys;
    };
    sync(scope);
    return {
        nodes: () => [...order.flatMap(k => rows.get(k).block.nodes()), anchor],
        update(s) {
            sync(s);
            // put the rows in order, from the end: a row already right before the next one stays where it is
            let ref = anchor;
            for (let i = order.length - 1; i >= 0; i--) {
                const ns = rows.get(order[i]).block.nodes();
                if (!ns.length) continue;
                if (ns[ns.length - 1].nextSibling !== ref || ns.some(n => n.parentNode !== ref.parentNode)) insert(ns, ref);
                ref = ns[0];
            }
        },
        drop(dom) {
            for (const row of rows.values()) row.block.drop(dom);
            if (dom) anchor.remove();
        },
    };
}
