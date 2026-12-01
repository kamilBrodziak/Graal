// Components' templates (core/ui/component/template.js): parsing, the plan, expressions. The DOM side (bind.js,
// component.js) runs in the browser test (e2e/smoke.py: the Games page is built from components).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHtml, compile, planOf, parseExpr, parseParts, evaluate, textOf, valueOf, decode } from '../extension/core/ui/component/template.js';

test('parseHtml: elements, attributes (quoted or not, case kept), void elements, comments, entities', () => {
    const t = parseHtml(`<div class="a" onclick={go} g:for="{xs}"><br><img src=x.png /><!-- c -->a &amp; b&nbsp;&#215;</div>`);
    assert.equal(t.length, 1);
    const div = t[0];
    assert.equal(div.type, 'el');
    assert.deepEqual(div.attrs, [
        ['class', 'a'],
        ['onclick', '{go}'],
        ['g:for', '{xs}'],
    ]);
    assert.deepEqual(
        div.kids.map(k => k.type + (k.tag ? `:${k.tag}` : '')),
        ['el:br', 'el:img', 'comment', 'text']
    );
    assert.equal(div.kids[3].value, 'a & b\u00a0×');
});

test('parseHtml: an unclosed or mismatched tag names the file and line', () => {
    assert.throws(() => parseHtml('<div>\n<span></div>', 'x.html'), /x\.html:2: <\/div> closes <span>/);
    assert.throws(() => parseHtml('<div>\n<p>', 'x.html'), /<p> \(line 2\) is never closed/);
});

test('expressions: a property path with an optional !, nothing else', () => {
    assert.deepEqual(parseExpr('{game.paid.date}'), { not: false, path: ['game', 'paid', 'date'], src: '{game.paid.date}' });
    assert.equal(parseExpr('{!loading}').not, true);
    assert.equal(parseExpr('{a && b}'), null);
    assert.equal(parseExpr('{a()}'), null);
    assert.throws(() => parseParts('{a > 1} games', 'f'), /isn't an expression/);
    const parts = parseParts('{n} games of {total}');
    assert.equal(parts.length, 3);
    assert.equal(parts[1], ' games of ');
});

test('evaluate: the component, then g:for names first; missing steps give undefined', () => {
    const vm = { title: 'T', game: { paid: null }, g: "vm's g" };
    const locals = Object.create(null);
    locals.g = { name: 'Brass' };
    const s = { vm, locals };
    assert.equal(evaluate(parseExpr('{g.name}'), s), 'Brass');
    assert.equal(evaluate(parseExpr('{title}'), s), 'T');
    assert.equal(evaluate(parseExpr('{game.paid.date}'), s), undefined);
    assert.equal(evaluate(parseExpr('{!game.paid}'), s), true);
    assert.equal(textOf(parseParts('{title}: {game.paid} {missing}!'), s), 'T:  !');
    assert.equal(valueOf(parseParts('{game}'), s), vm.game, 'one expression keeps its type');
    assert.equal(valueOf(parseParts('x-{title}'), s), 'x-T');
    assert.equal(textOf(parseParts('{n}'), { vm: { n: 0 }, locals: null }), '0');
});

test('compile: g:if / g:elseif / g:else chains on elements and <template>, whitespace between them ignored', () => {
    const plan = planOf(`
    <p g:if="{loading}">Loading…</p>
    <!-- why -->
    <p class="error" g:elseif="{error}">{error}</p>
    <template g:else><h2>{title}</h2></template>
    <span>after</span>`);
    assert.deepEqual(
        plan.map(n => n.k),
        ['if', 'el']
    );
    const [chain] = plan;
    assert.deepEqual(
        chain.branches.map(b => b.expr?.src ?? null),
        ['{loading}', '{error}', null]
    );
    assert.equal(chain.branches[2].node.k, 'frag');
    assert.equal(chain.branches[1].node.kids[0].k, 'tpl');
});

test('compile: a g:else / g:elseif without a g:if is an error naming the file', () => {
    assert.throws(() => planOf(`<p g:else>x</p>`, 'a.html'), /a\.html:1: g:else without a g:if/);
    assert.throws(() => planOf(`<p g:if="{a}">x</p> text <p g:elseif="{b}">y</p>`, 'a.html'), /g:elseif without/);
});

test('compile: g:for needs g:item and a key; rows can carry a g:if', () => {
    assert.throws(() => planOf(`<li g:for="{xs}" g:item="x">{x}</li>`, 'l.html'), /l\.html:1: g:for needs key=/);
    assert.throws(() => planOf(`<li g:for="{xs}" key="{x}">{x}</li>`, 'l.html'), /needs g:item/);
    const [f] = planOf(`<li g:for="{games}" g:item="g" g:index="i" key="{g.id}" g:if="{g.shown}">{g.name}</li>`);
    assert.equal(f.k, 'for');
    assert.deepEqual([f.item, f.index, f.key.src, f.list.src], ['g', 'i', '{g.id}', '{games}']);
    assert.equal(f.node.k, 'if');
    assert.equal(f.node.branches[0].node.tag, 'li');
});

test("compile: bindings, events, refs; a component's attributes become its camelCase props", () => {
    const [div] = planOf(`<div class="row" data-key="{key}" title="Edit {l.label}" onclick="{open}" g:ref="box"><g-game-row row-key="{k}" class="x" kind="game"></g-game-row></div>`);
    assert.deepEqual(div.attrs, [['class', 'row']]);
    assert.deepEqual(
        div.binds.map(b => b.name),
        ['data-key', 'title']
    );
    assert.deepEqual(div.events, [{ type: 'click', expr: parseExpr('{open}') }]);
    assert.equal(div.ref, 'box');
    const row = div.kids[0];
    assert.equal(row.comp, true);
    assert.deepEqual(row.binds[0].name, 'rowKey');
    assert.deepEqual(row.attrs, [
        ['class', 'x'],
        ['kind', 'game'],
    ]);
    assert.throws(() => planOf(`<button onclick="{!go}">x</button>`), /must name a method/);
});

test('compile: whitespace – indentation goes, a space between inline elements stays, text keeps its spaces', () => {
    const [p] = planOf(`<p>
      <strong>{n}</strong> <span class="muted"> ({year})</span>
    </p>`);
    assert.deepEqual(
        p.kids.map(k => k.k + (k.k === 'text' ? `:${JSON.stringify(k.value)}` : '')),
        ['el', 'text:" "', 'el']
    );
    assert.deepEqual(p.kids[2].kids[0].parts[0], ' (');
    const [svg] = planOf(`<svg viewBox="0 0 16 16"><path d="M2 3h12z"></path></svg>`);
    assert.equal(svg.svg, true);
    assert.equal(svg.kids[0].svg, true);
});

test('decode leaves unknown entities as they are', () => {
    assert.equal(decode('&foo; &lt;b&gt;'), '&foo; <b>');
});

test('compile works on the parsed tree too', () => {
    assert.equal(compile(parseHtml('<b>x</b>'))[0].tag, 'b');
});

test('compile: a space after a g:if element stays when no g:elseif / g:else follows', () => {
    const [div] = planOf(`<div>{name}<span g:if={year}> ({year})</span>
        <span class="badge">x</span></div>`);
    assert.deepEqual(
        div.kids.map(k => k.k + (k.k === 'text' ? `:${JSON.stringify(k.value)}` : '')),
        ['tpl', 'if', 'text:" "', 'el']
    );
});

test('compile: text at the edges of a <template> keeps its spaces (its content sits inline in its parent)', () => {
    const [span] = planOf(`<span>{grams}<template g:if={cost}>
        = <strong>{cost}</strong></template></span>`);
    const frag = span.kids[1].branches[0].node;
    assert.equal(frag.k, 'frag');
    assert.deepEqual(frag.kids[0], { k: 'text', value: ' = ' });
});

test('compile: text at the edges of an inline element keeps its space when formatting moved it to a new line', () => {
    const [div] = planOf(`<div><span class="muted">
        · {variant}</span><span>
        </span></div>`);
    assert.deepEqual(div.kids[0].kids[0].parts, [' · ', { not: false, path: ['variant'], src: '{variant}' }]);
    assert.deepEqual(div.kids[1].kids, [], 'whitespace alone at the edges still goes');
});
