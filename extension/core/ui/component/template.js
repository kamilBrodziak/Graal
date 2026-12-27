// @ts-check
// Templates of components (core/ui/component): an .html file parsed once into a "plan" – a tree of plain objects
// (elements, text with {bindings}, g:if chains, g:for lists) that bind.js turns into DOM and patches. No eval /
// new Function (MV3 CSP): expressions are property paths with an optional "!" ({loading}, {!g.paid}, {g.name}),
// looked up at render time. Pure: no DOM here, so it's unit tested in Node (tests/component.test.js).
//
// Plan nodes:
//   { k: "el", tag, svg, comp, attrs: [[name, value]], binds: [{ name, parts }], events: [{ type, expr }], ref,
//     focus: { expr, select } | null, html: expr | null, kids }  (focus: g:focus / g:select; expr null: when it appears)                                  an element (comp: a g-* component; its attributes set its props)
//   { k: "text", value } / { k: "tpl", parts }  text, static or with {bindings} (parts: strings and expressions)
//   { k: "frag", kids }                        a <template> without directives
//   { k: "if", branches: [{ expr, node }] }    a g:if / g:elseif / g:else chain (expr null: the else); a
//                                             g:switch's g:case / g:default too (their expr has eq)
//   { k: "for", list, item, index, key, node } a g:for list (key: an expression on the item, required)
// Expressions: { not, path: ["g", "name"], src: "{!g.name}" }; a g:case's also has eq: its value, as text.

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', hellip: '\u2026', times: '\u00d7' };
const EXPR = /^\{(!?)([A-Za-z_$][\w$]*(?:\.[\w$]+)*)\}$/;
const IN_TEXT = /\{(!?[A-Za-z_$][\w$]*(?:\.[\w$]+)*)\}/g;

/** @typedef {{ not: boolean, path: string[], src: string, eq?: string }} Expr */
/** @typedef {(string | Expr)[]} Parts */
/** @typedef {{ type: "el", tag: string, attrs: [string, string][], bare?: string[], kids: Node[], line: number } | { type: "text", value: string } | { type: "comment" }} Node */

/** "&amp;" -> "&", "&#215;" -> "×" (the entities templates use; others stay as they are). */
export function decode(s) {
    return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
        if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1));
        return ENTITIES[e.toLowerCase()] ?? m;
    });
}

/**
 * Well-formed HTML (what we write ourselves) -> a tree of { type: "el" | "text" | "comment" }. Attribute names keep
 * their case; values may be quoted or not ({path} unquoted). Throws on an unclosed or mismatched tag.
 * @param {string} src @param {string} [file] for error messages @returns {Node[]}
 */
export function parseHtml(src, file = 'template') {
    /** @type {Node[]} */
    const root = [];
    /** @type {{ tag: string, kids: Node[], line: number }[]} */
    const stack = [{ tag: '', kids: root, line: 0 }];
    let i = 0;
    const lineAt = at => src.slice(0, at).split('\n').length;
    const fail = (msg, at = i) => {
        throw new Error(`${file}:${lineAt(at)}: ${msg}`);
    };
    const top = () => stack[stack.length - 1];
    while (i < src.length) {
        if (src.startsWith('<!--', i)) {
            const end = src.indexOf('-->', i + 4);
            if (end < 0) fail('unclosed comment');
            top().kids.push({ type: 'comment' });
            i = end + 3;
        } else if (src.startsWith('</', i)) {
            const m = /^<\/([A-Za-z][\w:-]*)\s*>/.exec(src.slice(i));
            if (!m) fail('bad closing tag');
            const tag = m[1].toLowerCase();
            if (top().tag !== tag) fail(`</${tag}> closes <${top().tag || 'nothing'}>`);
            stack.pop();
            i += m[0].length;
        } else if (/^<[A-Za-z]/.test(src.slice(i, i + 2))) {
            const start = i;
            const m = /^<([A-Za-z][\w:-]*)/.exec(src.slice(i));
            const tag = m[1].toLowerCase();
            i += m[0].length;
            /** @type {[string, string][]} */
            const attrs = [];
            /** attributes written without a value (`<g-x row>`): on a component, its prop is true */
            const bare = [];
            let selfClose = false;
            for (;;) {
                const ws = /^\s*/.exec(src.slice(i));
                i += ws[0].length;
                if (src.startsWith('/>', i)) {
                    selfClose = true;
                    i += 2;
                    break;
                }
                if (src[i] === '>') {
                    i++;
                    break;
                }
                const a = /^([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/.exec(src.slice(i));
                if (!a) fail(`bad attribute in <${tag}>`);
                attrs.push([a[1], decode(a[2] ?? a[3] ?? a[4] ?? '')]);
                if (a[2] === undefined && a[3] === undefined && a[4] === undefined) bare.push(a[1]);
                i += a[0].length;
            }
            /** @type {Node} */
            const el = { type: 'el', tag, attrs, kids: [], line: lineAt(start) };
            if (bare.length) el.bare = bare;
            top().kids.push(el);
            if (!selfClose && !VOID.has(tag)) stack.push({ tag, kids: el.kids, line: el.line });
        } else {
            const end = src.indexOf('<', i + 1);
            const text = src.slice(i, end < 0 ? src.length : end);
            top().kids.push({ type: 'text', value: decode(text) });
            i += text.length;
        }
    }
    if (stack.length > 1) fail(`<${top().tag}> (line ${top().line}) is never closed`, src.length);
    return root;
}

/** "{!a.b}" -> { not: true, path: ["a", "b"] }; null when the text isn't one expression. @returns {Expr | null} */
export function parseExpr(s) {
    const m = EXPR.exec(s.trim());
    return m ? { not: m[1] === '!', path: m[2].split('.'), src: s.trim() } : null;
}

/** "{n} games" -> [Expr, " games"]; a "{" that isn't an expression is an error. @returns {Parts} */
export function parseParts(s, where = '') {
    /** @type {Parts} */
    const parts = [];
    let last = 0;
    for (const m of s.matchAll(IN_TEXT)) {
        if (m.index > last) parts.push(s.slice(last, m.index));
        parts.push(/** @type {Expr} */ (parseExpr(m[0])));
        last = m.index + m[0].length;
    }
    if (last < s.length) parts.push(s.slice(last));
    for (const p of parts) if (typeof p === 'string' && /\{[^}]*\}/.test(p)) throw new Error(`${where}: "${p.match(/\{[^}]*\}/)[0]}" isn't an expression (a property path, optionally with "!")`);
    return parts;
}

// elements that flow inline by default (Prettier's list, which decides where formatting may add line breaks;
// custom elements count as inline there too)
const INLINE = new Set('a abbr b bdo br button cite code dfn em i img input kbd label output q s samp select small span strong sub sup textarea u var'.split(' '));
const inline = n => n?.type === 'el' && (INLINE.has(n.tag) || n.tag.includes('-'));

/**
 * Text whitespace as the browser shows it, so formatting the .html (Prettier) doesn't change what's drawn: runs of
 * whitespace become one space; whitespace-only text goes away at the start / end of an element and next to a block
 * element when it holds a line break (indentation), else it stays one space (between two inline elements).
 */
function condense(kids, pre, edges = true) {
    if (pre) return kids;
    const out = [];
    kids.forEach((n, i) => {
        if (n.type === 'comment') return out.push(n);
        if (n.type !== 'text') return out.push(n);
        if (/^\s*$/.test(n.value)) {
            const prev = kids[i - 1];
            const next = kids[i + 1];
            if ((edges && (!prev || !next)) || prev?.type === 'comment' || next?.type === 'comment') return;
            if (/[\n\r]/.test(n.value) && !(inline(prev) && inline(next))) return;
            return out.push({ type: 'text', value: ' ' });
        }
        // the first / last text of a block element (or the top) loses whitespace that holds a line break (formatting)
        let v = n.value;
        if (edges && i === 0) v = v.replace(/^\s*[\n\r]\s*/, '');
        if (edges && i === kids.length - 1) v = v.replace(/\s*[\n\r]\s*$/, '');
        out.push({ type: 'text', value: v.replace(/\s+/g, ' ') });
    });
    return out.filter(n => n.type !== 'text' || n.value);
}

const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

/**
 * A parsed tree -> the plan of a template. file: named in errors (a g:else without a g:if, a g:for without
 * a key, a bad expression).
 * @param {Node[]} tree @param {string} [file]
 */
export function compile(tree, file = 'template') {
    const where = n => `${file}:${n.line}`;
    const attr = (n, name) => n.attrs.find(a => a[0] === name)?.[1];
    const expr = (n, name, required = true) => {
        const v = attr(n, name);
        if (v === undefined) return null;
        const e = parseExpr(v);
        if (!e && required) throw new Error(`${where(n)}: ${name}="${v}" must be one {expression}`);
        return e;
    };

    /** One element, its directives already taken off (for / if handled by the caller). */
    function element(n, svg, pre) {
        svg = svg || n.tag === 'svg';
        const switched = attr(n, 'g:switch') !== undefined;
        if (n.tag === 'template') return { k: 'frag', kids: switched ? [cases(n, svg, pre)] : list(n.kids, svg, pre, false) };
        const comp = n.tag.startsWith('g-');
        const node = { k: 'el', tag: n.tag, svg, comp, attrs: [], binds: [], events: [], ref: null, focus: null, html: null, kids: [] };
        for (const [name, value] of n.attrs) {
            if (/^(g:(if|elseif|else|for|item|index|switch|case|default)|key)$/.test(name)) continue;
            if (name === 'g:ref') node.ref = value;
            else if (name === 'g:html') {
                const e = parseExpr(value);
                if (!e || e.not) throw new Error(`${where(n)}: g:html="${value}" must be one {expression}`);
                if (n.kids.some(c => c.type === 'el' || (c.type === 'text' && c.value.trim()))) throw new Error(`${where(n)}: an element with g:html has no children of its own`);
                node.html = e;
            } else if (name === 'g:focus' || name === 'g:select') {
                if (node.focus) throw new Error(`${where(n)}: g:focus and g:select together: g:select focuses too`);
                const e = value ? parseExpr(value) : null;
                if (value && !e) throw new Error(`${where(n)}: ${name}="${value}" must be one {expression} (or nothing: when it appears)`);
                node.focus = { expr: e, select: name === 'g:select' };
            } else if (/^on[a-z]/.test(name)) {
                const e = parseExpr(value);
                if (!e || e.not) throw new Error(`${where(n)}: ${name}="${value}" must name a method: {handler}`);
                node.events.push({ type: name.slice(2), expr: e });
            } else if (value.includes('{')) {
                const parts = parseParts(value, where(n));
                node.binds.push({ name: comp ? propName(name) : name, parts });
            } else {
                // a bare attribute on a component (`<g-item-picker row>`) sets its prop to true, as in HTML
                const flag = comp && !ELEMENT_ATTR.test(name) && !!n.bare?.includes(name);
                node.attrs.push([comp ? propName(name) : name, flag ? true : value]);
            }
        }
        // an inline element's text keeps a space at its start / end (" · Polish" in a <span>): formatting may move it
        // onto its own line, and the browser still shows it
        node.kids = switched ? [cases(n, svg, pre)] : list(n.kids, svg, pre || n.tag === 'pre' || n.tag === 'textarea', !inline(n));
        return node;
    }

    /**
     * g:switch={path} on an element or <template>: its children are g:case="value" (shown while the path's value is
     * that text) and at most one g:default, last – an if chain (branches tried in order) over one value.
     */
    function cases(n, svg, pre) {
        const on = expr(n, 'g:switch');
        if (!on || on.not) throw new Error(`${where(n)}: g:switch="${attr(n, 'g:switch')}" must be one {path} without "!"`);
        const branches = [];
        for (const c of n.kids) {
            if (c.type === 'comment' || (c.type === 'text' && /^\s*$/.test(c.value))) continue;
            if (c.type === 'text') throw new Error(`${where(n)}: text "${c.value.trim()}" right in a g:switch: put it in a g:case`);
            const is = attr(c, 'g:case');
            const fallback = attr(c, 'g:default') !== undefined;
            if (is === undefined && !fallback) throw new Error(`${where(c)}: <${c.tag}> in a g:switch needs g:case="value" or g:default`);
            if (branches.some(b => !b.expr)) throw new Error(`${where(c)}: g:default must be the last child of a g:switch`);
            if (is?.includes('{')) throw new Error(`${where(c)}: g:case="${is}" is a fixed value, not an {expression}`);
            if (c.attrs.some(a => /^g:(if|elseif|else|for)$/.test(a[0]))) throw new Error(`${where(c)}: a g:case can't have g:if / g:for too: put them on an element inside it`);
            branches.push({ expr: fallback ? null : { ...on, eq: is, src: `${on.src} == '${is}'` }, node: element(c, svg, pre) });
        }
        if (!branches.length) throw new Error(`${where(n)}: a g:switch without a g:case`);
        return { k: 'if', branches };
    }
    // a component's attributes are its props (row-key -> rowKey), except the ones every element has
    const ELEMENT_ATTR = /^(class|style|id|title|hidden|slot|role|data-.*|aria-.*)$/;
    const propName = name => (ELEMENT_ATTR.test(name) ? name : camel(name));

    /** An element with its g:for / g:if. */
    function node(n, svg, pre) {
        const each = expr(n, 'g:for');
        if (each) {
            const item = attr(n, 'g:item');
            if (!item) throw new Error(`${where(n)}: g:for needs g:item="name"`);
            const key = expr(n, 'key');
            if (!key) throw new Error(`${where(n)}: g:for needs key="{${item}.id}" (rows are reused by key)`);
            if (attr(n, 'g:elseif') !== undefined || attr(n, 'g:else') !== undefined) throw new Error(`${where(n)}: g:for can't be on a g:elseif / g:else; wrap it in a <template>`);
            const inner = attr(n, 'g:if') !== undefined ? { k: 'if', branches: [{ expr: expr(n, 'g:if'), node: element(n, svg, pre) }] } : element(n, svg, pre);
            return { k: 'for', list: each, item, index: attr(n, 'g:index') || null, key, node: inner };
        }
        return element(n, svg, pre);
    }

    /**
     * Children: text and elements, g:if / g:elseif / g:else siblings joined into chains. edges: false for a
     * <template>'s children – its content sits inline among its parent's, so a space at its start or end can matter
     * (" = <strong>…" after the text before it); CSS drops one at the start of a line anyway.
     */
    function list(kids, svg, pre, edges = true) {
        const out = [];
        /** the chain open for a g:elseif / g:else to join */
        let chain = null;
        const nodes = condense(kids, pre, edges);
        /** the next element after i is a g:elseif / g:else (only whitespace and comments between) */
        const branchNext = i => {
            for (const n of nodes.slice(i + 1)) {
                if (n.type === 'comment' || (n.type === 'text' && /^\s*$/.test(n.value))) continue;
                return n.type === 'el' && (attr(n, 'g:elseif') !== undefined || attr(n, 'g:else') !== undefined);
            }
            return false;
        };
        for (const [i, n] of nodes.entries()) {
            if (n.type === 'comment') continue;
            if (n.type === 'text') {
                if (chain && /^\s*$/.test(n.value) && branchNext(i)) continue; // between the branches of a chain
                chain = null;
                const parts = parseParts(n.value, file);
                out.push(parts.every(p => typeof p === 'string') ? { k: 'text', value: parts.join('') } : { k: 'tpl', parts });
                continue;
            }
            const isIf = attr(n, 'g:if') !== undefined && attr(n, 'g:for') === undefined;
            const isElif = attr(n, 'g:elseif') !== undefined;
            const isElse = attr(n, 'g:else') !== undefined;
            if ((isElif || isElse) && !chain) throw new Error(`${where(n)}: ${isElif ? 'g:elseif' : 'g:else'} without a g:if (or g:elseif) right before it`);
            if (isIf) {
                chain = { k: 'if', branches: [{ expr: expr(n, 'g:if'), node: node(n, svg, pre) }] };
                out.push(chain);
            } else if (isElif) chain.branches.push({ expr: expr(n, 'g:elseif'), node: node(n, svg, pre) });
            else if (isElse) {
                chain.branches.push({ expr: null, node: node(n, svg, pre) });
                chain = null;
            } else {
                chain = null;
                out.push(node(n, svg, pre));
            }
        }
        return out;
    }
    return list(tree, false, false);
}

/** The plan of an .html template. */
export const planOf = (src, file) => compile(parseHtml(src, file), file);

/** A ref / computed (reactivity.js) gives its value, like in Vue templates. */
const unref = v => (v !== null && typeof v === 'object' && v.__v_isRef === true ? v.value : v);

/**
 * An expression's value. scope: the component (`vm`) and the names g:for put in scope (`locals`, looked up
 * first). A missing step gives undefined, never an error; a ref / computed on the way gives its value.
 * @param {Expr} e @param {{ vm: any, locals: any }} scope
 */
export function evaluate(e, scope) {
    const [first, ...rest] = e.path;
    let v = unref(scope.locals && first in scope.locals ? scope.locals[first] : scope.vm[first]);
    for (const p of rest) v = v == null ? undefined : unref(v[p]);
    if (e.eq !== undefined) return v != null && String(v) === e.eq;
    return e.not ? !v : v;
}

/** Text parts -> a string (null / undefined -> ""). @param {Parts} parts */
export const textOf = (parts, scope) => parts.map(p => (typeof p === 'string' ? p : (v => (v == null || v === false ? '' : String(v)))(evaluate(p, scope)))).join('');

/** An attribute's value: one expression keeps its type (true / false / an object); mixed text is a string. */
export const valueOf = (parts, scope) => (parts.length === 1 && typeof parts[0] !== 'string' ? evaluate(parts[0], scope) : textOf(parts, scope));
