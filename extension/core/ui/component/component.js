// Components (docs/component-framework.md): custom elements with a template (.html), styles (.css) and a class
// (.js) in one folder, re-rendered when data they read changes – their own fields, their props, or any reactive
// object (core/vendor/reactivity.js) they were given or import. A child that changes data it was given updates
// every component showing it, no events needed.
//
//   // gameRow/gameRow.js (+ gameRow.html, gameRow.css) -> <g-game-row>
//   export class GameRow extends Component {
//       game = prop(); // a public prop, set by the parent's template (game={g}); re-renders on change
//       draft = track({}); // deep-reactive; other fields are shallow (reassigning re-renders)
//       open = false;
//
//       get heading() {
//           return this.game.name; // getters: derived values for the template
//       }
//
//       toggle() {
//           this.open = !this.open; // handlers: onclick={toggle}
//       }
//   }
//
// Nothing registers a component by hand: load(url) loads one with every component its template uses (by tag: a
// sibling folder, or extension/components/ for the shared ones listed in components/index.js), so a page loads its
// top component and renders it. Lifecycle: fields become reactive when the element is made; connectedCallback (the
// first render right after it), renderedCallback (after every render, once the components inside it have rendered too – like LWC), disconnectedCallback. Renders are batched: one per
// microtask per component, parents before children; renderAround(fn) wraps them (games: one lookup index per batch).
import { ReactiveEffect, reactive, shallowReactive, pauseTracking, resetTracking, watch } from '../../vendor/reactivity.js';
import { planOf } from './template.js';
import { instantiate } from './bind.js';
import { pageSheet, baseSheet, sheetOf } from './styles.js';
import { labelsOf } from './labels.js';

export { format, setLanguage, currentLanguage, UI_LANGUAGES } from './labels.js';

const S = Symbol('mg-component');
const LABELS = Symbol('labels');
const isObj = v => v !== null && typeof v === 'object';

const PROP = Symbol('prop');
const TRACK = Symbol('track');
/**
 * A public prop (what LWC's `@api` / a `@public` decorator would mark – Chrome runs no decorators):
 * `item = prop();`, `kind = prop('game');`. The parent's template sets it (row-key={k} -> rowKey); it re-renders on
 * change, and the parent's object stays reactive in it.
 */
export const prop = value => ({ [PROP]: true, value });
/** A deep-reactive field (changes inside the object re-render too): `draft = track({});`. Other fields are shallow. */
export const track = value => ({ [TRACK]: true, value });

export class Component extends HTMLElement {
    constructor() {
        super();
        // props set before the class was defined (an element created early): kept, they win over the field defaults
        const pre = {};
        for (const k of Object.keys(this)) {
            pre[k] = this[k];
            delete this[k];
        }
        Object.defineProperty(this, S, {
            value: { props: shallowReactive({}), pre, effect: null, block: null, depth: 0, dirty: false, listeners: [], watches: [], moved: false },
        });
        /** Elements with g:ref="name" in the template. */
        Object.defineProperty(this, 'refs', { value: {}, writable: true });
    }

    connectedCallback() {}

    disconnectedCallback() {}

    renderedCallback() {}

    /** The component's labels in the app's language (<name>.labels.json, labels.js): this.labels.key, {labels.key}. */
    get labels() {
        const l = this.constructor[LABELS];
        if (!l) throw new Error(`<${this.localName}>: no labels file was loaded`);
        return l;
    }

    /** A real event from this component (bubbles out of shadow roots). */
    dispatch(name, detail) {
        this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
    }

    /** An event listener on something outside (document, window) while this component is on the page. */
    listen(target, type, fn) {
        const l = [target, type, fn];
        this[S].listeners.push(l);
        if (this.isConnected) target.addEventListener(type, fn);
    }

    /**
     * Calls fn(value, old) when what source() returns changes – shared data (mp.model, rs.bgg) or anything else
     * reactive, read or not by the template; once per burst of changes (after the code making them). { now: true }:
     * also right away (old undefined); { deep: true }: changes inside the value count. Call it in connectedCallback;
     * it stops when the component leaves the page. A prop the parent sets: an accessor prop's setter instead
     * (static api).
     * @returns a function that stops it sooner
     */
    watch(source, fn, { now = false, deep = false } = {}) {
        const s = this[S];
        if (s.moved) return () => {}; // connected again after a g:for move: its watches still run
        let queued = false;
        const stop = watch(source, (v, old) => untracked(() => fn.call(this, v, old)), {
            immediate: now,
            deep,
            scheduler: (job, first) => {
                if (first) return job();
                if (queued) return;
                queued = true;
                queueMicrotask(() => {
                    queued = false;
                    if (s.effect) job();
                });
            },
        });
        s.watches.push(stop);
        return stop;
    }

    /** Re-render now (after a change made on raw data, which nothing tracks). */
    render() {
        schedule(this);
    }
}

/* ---------- loading ---------- */

const text = async url => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.text();
};

/** A component's tag: "g-" + its file name in kebab-case (gameBought.js -> g-game-bought). */
export const tagOf = name => `g-${name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`;
/** The file name of a tag (g-game-bought -> gameBought). */
export const nameOf = tag => tag.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
/** The class a component module exports: GameBought for gameBought.js. */
export const classNameOf = name => name[0].toUpperCase() + name.slice(1);

/** Where the shared components are (extension/components/, its index.js lists them). */
const SHARED = new URL('../../../components/', import.meta.url);
let sharedNames = null;

/** A tag used in a component at `from` -> its module: a shared component, else a sibling folder of `from`'s. */
async function urlOf(tag, from) {
    const name = nameOf(tag);
    sharedNames ??= import(new URL('index.js', SHARED).href).then(m => new Set(m.SHARED));
    return (await sharedNames).has(name) ? new URL(`${name}/${name}.js`, SHARED) : new URL(`../${name}/${name}.js`, from);
}

/** Stylesheets several components share (`static sheets`), fetched once each. */
const sharedSheets = new Map();
const sharedSheet = url => {
    const k = String(url);
    if (!sharedSheets.has(k))
        sharedSheets.set(
            k,
            text(url).then(css => sheetOf(css, url))
        );
    return sharedSheets.get(k);
};

/** The tags a template's plan uses. */
function tagsIn(nodes, out = new Set()) {
    for (const n of nodes) {
        if (n.k === 'el' && n.comp) out.add(n.tag);
        if (n.kids) tagsIn(n.kids, out);
        if (n.branches)
            tagsIn(
                n.branches.map(b => b.node),
                out
            );
        if (n.node) tagsIn([n.node], out);
    }
    return out;
}

/** The first steps of every path a template's plan reads ("labels" for {labels.x}). */
function pathsIn(nodes, out = new Set()) {
    const expr = e => e && typeof e === 'object' && e.path && out.add(e.path[0]);
    for (const n of nodes) {
        for (const b of n.binds || []) b.parts.forEach(expr);
        (n.parts || []).forEach(expr);
        for (const e of n.events || []) expr(e.expr);
        [n.list, n.key].forEach(expr);
        for (const b of n.branches || []) expr(b.expr);
        if (n.kids) pathsIn(n.kids, out);
        if (n.branches)
            pathsIn(
                n.branches.map(b => b.node),
                out
            );
        if (n.node) pathsIn([n.node], out);
    }
    return out;
}

const loading = new Map();

/**
 * Loads and registers the component at `url` (its .js) and, first, every component its template uses: once this
 * resolves, it renders at once. The module exports the class named after the file (`export class GameBought extends
 * Component` in gameBought.js); its tag is "g-" + the file name in kebab-case. Its template and styles are the .html /
 * .css next to it (`static css = false`: none); `static sheets = ['../shared.css']`: stylesheets it shares with
 * other components (before its own). -> the registered class
 */
export function load(url, within = new Set()) {
    const key = new URL(url).href;
    if (!loading.has(key)) loading.set(key, loadNow(key, within));
    return loading.get(key);
}

async function loadNow(url, within) {
    const name = new URL(url).pathname.split('/').pop().replace(/\.js$/, '');
    const tag = tagOf(name);
    const mod = await import(url);
    const Cls = mod[classNameOf(name)];
    if (!(Cls?.prototype instanceof Component)) throw new Error(`${url}: it must export class ${classNameOf(name)} extends Component`);
    const [html, css, sheets] = await Promise.all([
        text(new URL(`${name}.html`, url)),
        Cls.css === false ? '' : text(new URL(`${name}.css`, url)),
        Promise.all((Cls.sheets || []).map(p => sharedSheet(new URL(p, url)))),
    ]);
    const plan = planOf(html, `${name}.html`);
    // its labels, when the template or the class reads them ({labels.x}, this.labels)
    if (pathsIn(plan).has('labels') || /\bthis\.labels\b/.test(Cls.toString())) {
        const file = `${name}.labels.json`;
        Cls[LABELS] = labelsOf(JSON.parse(await text(new URL(file, url))), file);
    }
    // the components it uses first (one that uses itself, or an ancestor, is registered by then)
    const chain = new Set([...within, url]);
    // a component of another feature it names itself (static uses = { 'g-tag': '../relative/path.js' })
    const kids = await Promise.all([...tagsIn(plan)].filter(t => t !== tag).map(t => (Cls.uses?.[t] ? new URL(Cls.uses[t], url) : urlOf(t, url))));
    await Promise.all(kids.filter(k => !chain.has(k.href)).map(k => load(k, chain)));
    return register(tag, Cls, plan, [...sheets, ...(css ? [sheetOf(css, url)] : [])]);
}

function register(tag, Cls, plan, sheets) {
    if (customElements.get(tag)) return customElements.get(tag);
    clashes(Cls, tag);
    const Defined = class extends Cls {
        constructor() {
            super();
            // the class's fields are set by now: they become reactive (props and tracked ones as they're marked)
            fields(this);
        }

        connectedCallback() {
            // moved by g:for (disconnected and connected again at once): still running, its watches too
            this[S].moved = !!this[S].effect;
            untracked(() => super.connectedCallback());
            this[S].moved = false;
            start(this, plan, sheets);
        }

        disconnectedCallback() {
            untracked(() => super.disconnectedCallback());
            // a row moved by g:for is disconnected and connected again at once: stop only when it stays out
            queueMicrotask(() => !this.isConnected && stop(this));
        }
    };
    Object.defineProperty(Defined, 'name', { value: Cls.name });
    customElements.define(tag, Defined);
    return Defined;
}

/**
 * A component's methods, getters and props must not reuse an element's own names (remove, click, focus, title,
 * hidden…): a handler called "remove" would break taking the element out of the page.
 */
function clashes(Cls, tag) {
    const own = new Set();
    for (let p = Cls.prototype; p && p !== Component.prototype; p = Object.getPrototypeOf(p)) Object.getOwnPropertyNames(p).forEach(n => own.add(n));
    own.delete('constructor');
    for (const n of ['connectedCallback', 'disconnectedCallback', 'renderedCallback']) own.delete(n);
    const bad = [...own].filter(n => n in HTMLElement.prototype);
    if (bad.length) throw new Error(`<${tag}>: ${bad.join(', ')} ${bad.length > 1 ? 'are' : 'is'} an element's own name: rename it`);
}

const untracked = fn => {
    pauseTracking();
    try {
        return fn();
    } finally {
        resetTracking();
    }
};

/**
 * Own fields -> accessors over a shallow-reactive store, right after construction: `prop()` ones are the public
 * props, `track()` ones deep-reactive. Values set on the element before it was defined win over the defaults.
 */
function fields(vm) {
    const s = vm[S];
    const own = {};
    for (const k of Object.keys(vm)) {
        own[k] = vm[k];
        delete vm[k];
    }
    const props = (vm.constructor.props ??= new Set());
    for (const [k, v] of Object.entries(own)) {
        if (k in HTMLElement.prototype) throw new Error(`<${vm.localName}>: the field "${k}" is an element's own name: rename it`);
        const marked = isObj(v) && (v[PROP] || v[TRACK]);
        if (isObj(v) && v[PROP]) props.add(k);
        const deep = isObj(v) && !!v[TRACK];
        const value = k in s.pre ? s.pre[k] : marked ? v.value : v;
        s.props[k] = deep && isObj(value) ? reactive(value) : value;
        Object.defineProperty(vm, k, {
            get: () => s.props[k],
            set: x => {
                s.props[k] = deep && isObj(x) ? reactive(x) : x;
            },
            configurable: true,
        });
    }
    // accessor props (static api = ['name'] with get / set name, like LWC's @api): the parent's value goes through
    // the setter; one set before the class was defined too
    for (const k of vm.constructor.api || []) {
        const d = accessorOf(vm, k);
        if (!d?.set || !d?.get) throw new Error(`<${vm.localName}>: "${k}" is in static api but has no get and set ${k}`);
        props.add(k);
        if (k in s.pre) vm[k] = s.pre[k];
    }
}

/** A get / set pair on the component's class (or one it extends). */
function accessorOf(vm, k) {
    for (let p = Object.getPrototypeOf(vm); p && p !== Component.prototype; p = Object.getPrototypeOf(p)) {
        const d = Object.getOwnPropertyDescriptor(p, k);
        if (d) return d;
    }
    return null;
}

/* ---------- rendering ---------- */

const arounds = [];
/** Wraps every batch of renders (and a first render outside one): wrap(run) must call run() once. */
export const renderAround = wrap => !arounds.includes(wrap) && arounds.push(wrap);
const around = run => arounds.reduceRight((next, w) => () => w(next), run)();

const depthOf = el => {
    let d = 0;
    for (let n = el.getRootNode()?.host; n; n = n.getRootNode()?.host) d++;
    return d;
};

function start(vm, plan, sheets) {
    const s = vm[S];
    for (const [t, type, fn] of s.listeners) t.addEventListener(type, fn);
    if (s.effect) return; // moved, never stopped
    live.add(vm);
    if (!vm.shadowRoot) {
        vm.attachShadow({ mode: 'open' });
        vm.shadowRoot.adoptedStyleSheets = [pageSheet(), baseSheet, ...sheets];
    }
    s.depth = depthOf(vm);
    s.scope = { vm, locals: null };
    s.effect = new ReactiveEffect(() => draw(vm, plan));
    s.effect.scheduler = () => schedule(vm);
    // a first render is now (the components inside it render as they're added); outside a batch of renders (a page
    // mounted) the renderedCallbacks run once the outermost one is done – the whole new tree drawn
    starting++;
    try {
        around(() => s.effect.run());
    } finally {
        starting--;
    }
    if (!starting && !flushing) renderedNow();
}

function draw(vm, plan) {
    const s = vm[S];
    s.dirty = false;
    try {
        if (!s.block) {
            s.block = instantiate(plan, s.scope);
            vm.shadowRoot.append(...s.block.nodes());
        } else s.block.update(s.scope);
    } catch (e) {
        console.error(`<${vm.localName}> render failed:`, e);
    }
    // like LWC: after the components inside it have rendered too (renderedNow, at the end of the batch)
    rendered.add(vm);
}

function stop(vm) {
    const s = vm[S];
    live.delete(vm);
    for (const [t, type, fn] of s.listeners) t.removeEventListener(type, fn);
    for (const w of s.watches.splice(0)) w();
    s.effect?.stop();
    s.effect = null;
    queue.delete(vm);
    rendered.delete(vm);
}

const queue = new Set();
/** the components on the page (started, not stopped) */
const live = new Set();

/**
 * Every component on the page draws again (patched in place: open rows, scroll and focus stay) – after data changed
 * that reactivity can't see (a file reloaded or merged into the objects held, raw).
 */
export function renderAll() {
    for (const vm of live) schedule(vm);
}
/** rendered, their renderedCallback not run yet */
const rendered = new Set();
let pending = false;
let flushing = false;
/** first renders under way (start() inside start(): components inside a new one) */
let starting = 0;

function schedule(vm) {
    vm[S].dirty = true;
    queue.add(vm);
    if (pending) return;
    pending = true;
    queueMicrotask(flush);
}

function flush() {
    try {
        flushNow();
    } finally {
        pending = false;
    }
}
function flushNow() {
    flushing = true;
    try {
        around(() => {
            // renders until none is left, then the renderedCallbacks; renders they cause go round again
            for (let pass = 0; queue.size || rendered.size; pass++) {
                if (pass > 50) {
                    console.error(
                        'Components keep re-rendering each other: stopped',
                        [...queue, ...rendered].map(v => v.localName)
                    );
                    queue.clear();
                    rendered.clear();
                    break;
                }
                if (!queue.size) {
                    renderedNow();
                    continue;
                }
                const list = [...queue].sort((a, b) => a[S].depth - b[S].depth);
                queue.clear();
                for (const vm of list) if (vm[S].dirty && vm[S].effect) vm[S].effect.run();
            }
        });
    } finally {
        flushing = false;
    }
}

/** The renderedCallbacks waiting: deepest first, so a component's runs after the components inside it. */
function renderedNow() {
    const list = [...rendered].sort((a, b) => b[S].depth - a[S].depth);
    rendered.clear();
    for (const vm of list) {
        if (!vm.isConnected) continue;
        try {
            untracked(() => vm.renderedCallback());
        } catch (e) {
            console.error(`<${vm.localName}> renderedCallback failed:`, e);
        }
    }
}
