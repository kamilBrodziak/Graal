// Components' templates (core/ui/component/template.js): parsing, the plan, expressions. The DOM side (bind.js,
// component.js) runs in the browser test (e2e/smoke.py: the Games page is built from components).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHtml, compile, planOf, parseExpr, parseParts, evaluate, textOf, valueOf, decode } from '../extension/core/ui/component/template.js';
import { format } from '../extension/core/ui/component/labels.js';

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

test('compile: g:switch on an element or <template> is an if chain of its g:case / g:default children', () => {
    const [div] = planOf(`<div class="body" g:switch={sec.kind}>
        <p g:case="text">t</p>
        <!-- a comment between cases -->
        <template g:case="list"><b>l</b></template>
        <p g:default>other</p>
    </div>`);
    assert.equal(div.tag, 'div');
    assert.deepEqual(div.attrs, [['class', 'body']], 'g:switch is no attribute of the element');
    const [chain] = div.kids;
    assert.equal(chain.k, 'if');
    assert.deepEqual(
        chain.branches.map(b => b.expr && b.expr.eq),
        ['text', 'list', null]
    );
    assert.deepEqual(chain.branches[0].node.attrs, [], 'nor g:case of its child');
    assert.equal(chain.branches[1].node.k, 'frag');
    const [frag] = planOf(`<template g:switch={pp.view}><p g:case="loading">…</p></template>`);
    assert.equal(frag.k, 'frag');
    assert.equal(frag.kids[0].k, 'if');
});

test('evaluate: a g:case is on while the value, as text, is its value', () => {
    const [{ kids }] = planOf(`<div g:switch={v}><p g:case="a">a</p><p g:case="2">2</p></div>`);
    const [a, two] = kids[0].branches.map(b => b.expr);
    const on = (e, v) => evaluate(e, { vm: { v }, locals: null });
    assert.deepEqual([on(a, 'a'), on(a, 'b'), on(a, undefined), on(a, null)], [true, false, false, false]);
    assert.deepEqual([on(two, 2), on(two, '2')], [true, true]);
});

test('compile: g:focus / g:select: an expression, or bare (when the element appears); not attributes', () => {
    const [on] = planOf(`<input g:focus={editing}>`);
    assert.deepEqual(on.focus, { expr: { not: false, path: ['editing'], src: '{editing}' }, select: false });
    assert.deepEqual(on.attrs, []);
    const [bare] = planOf(`<button g:focus>OK</button>`);
    assert.deepEqual(bare.focus, { expr: null, select: false });
    const [sel] = planOf(`<input g:select={!done}>`);
    assert.equal(sel.focus.select, true);
    assert.equal(sel.focus.expr.not, true);
    assert.equal(planOf(`<input>`)[0].focus, null);
    assert.throws(() => planOf(`<input g:focus="yes">`, 'a.html'), /a\.html:1: g:focus="yes" must be one \{expression\}/);
    assert.throws(() => planOf(`<input g:focus g:select>`), /g:focus and g:select together/);
});

test('compile: g:html: one expression, on an element with no children of its own', () => {
    const [box] = planOf(`<div class={look} g:html={html}></div>`);
    assert.deepEqual(box.html, { not: false, path: ['html'], src: '{html}' });
    assert.deepEqual(
        box.binds.map(b => b.name),
        ['class']
    );
    assert.throws(() => planOf(`<div g:html="x"></div>`, 'a.html'), /a.html:1: g:html="x" must be one {expression}/);
    assert.throws(() => planOf(`<div g:html={h}><b>x</b></div>`), /no children of its own/);
});

test('compile: g:switch mistakes are errors naming the file', () => {
    assert.throws(() => planOf(`<div g:switch={!x}><p g:case="a"></p></div>`, 'a.html'), /a\.html:1: g:switch="\{!x\}" must be one \{path\}/);
    assert.throws(() => planOf(`<div g:switch={x}><p>no case</p></div>`), /needs g:case="value" or g:default/);
    assert.throws(() => planOf(`<div g:switch={x}>text<p g:case="a"></p></div>`), /right in a g:switch/);
    assert.throws(() => planOf(`<div g:switch={x}><p g:default></p><p g:case="a"></p></div>`), /g:default must be the last/);
    assert.throws(() => planOf(`<div g:switch={x}><p g:case="{y}"></p></div>`), /fixed value/);
    assert.throws(() => planOf(`<div g:switch={x}><p g:case="a" g:if={y}></p></div>`), /can't have g:if \/ g:for too/);
    assert.throws(() => planOf(`<div g:switch={x}></div>`), /without a g:case/);
});

test("a bare attribute on a component sets its prop to true (<g-item-picker row>); an element's stays ''", () => {
    const [picker] = compile(parseHtml('<g-item-picker ctx={game} row show-all hidden data-x></g-item-picker>'));
    assert.deepEqual(picker.attrs, [
        ['row', true],
        ['showAll', true],
        ['hidden', ''],
        ['data-x', ''],
    ]);
    // written with a value, it's that text
    assert.deepEqual(compile(parseHtml('<g-x row=""></g-x>'))[0].attrs, [['row', '']]);
    assert.deepEqual(compile(parseHtml('<input disabled>'))[0].attrs, [['disabled', '']]);
});

test('format: a value in its place, one or many by its number, a name without a value as it is', () => {
    const plays = '{n} {n|play|plays}';
    assert.equal(format(plays, { n: 1 }), '1 play');
    assert.equal(format(plays, { n: '1' }), '1 play');
    assert.equal(format(plays, { n: 0 }), '0 plays');
    assert.equal(format(plays, { n: '1,021' }), '1,021 plays');
    assert.equal(format('{a} of {b}', { a: 2 }), '2 of {b}');
});
