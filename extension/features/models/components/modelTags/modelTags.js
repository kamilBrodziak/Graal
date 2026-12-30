// <g-model-tags>: the tags, at the end of Basics, in one box with the field to add yours – made by themselves (the game's
// names + common insert tags; filled chips), plus yours (outlined), the most important first (the game, its insert
// tags, yours). × removes either kind (⋯ puts a removed one back; removing one lets the next move up): MakerWorld takes
// the first 10, Printables all of them, spaces written as _.
import { Component, format } from '../../../../core/ui/component/component.js';
import { buildTags, TAG_LIMITS } from '../../../../core/text.js';
import { mp } from '../../model-data.js';

const MW = TAG_LIMITS.makerworld;

export class ModelTags extends Component {
    static sheets = ['../model.css'];

    get tags() {
        return mp.model.tags || { extra: [], removed: [] };
    }

    get chips() {
        const t = this.tags;
        const extra = new Set(t.extra || []);
        return buildTags(mp.model.game, { ...t, site: 'makerworld', max: 999 }).map((name, i) => ({
            key: name,
            name,
            cls: ['chip', extra.has(name) ? 'mine' : 'gen', i >= MW ? 'rest' : ''].filter(Boolean).join(' '),
            hint: i >= MW ? format(this.labels.overLimit, { max: MW }) : extra.has(name) ? this.labels.yours : this.labels.automatic,
        }));
    }

    get counter() {
        const n = this.chips.length;
        const p = buildTags(mp.model.game, { ...this.tags, site: 'printables', max: 999 }).length;
        return format(this.labels.counter, { n: Math.min(n, MW), max: MW, p });
    }

    get removed() {
        return (this.tags.removed || []).map(name => ({ key: name, name: format(this.labels.restore, { tag: name }) }));
    }

    dropTag(e, { c }) {
        const t = this.own();
        t.removed = [...(t.removed || []), c.name];
        t.extra = (t.extra || []).filter(x => x !== c.name);
    }

    keyed(e) {
        if (e.key !== 'Enter' && e.key !== ',') return;
        e.preventDefault();
        this.addTyped();
    }

    /** What's typed (several apart by commas) becomes tags of yours. */
    addTyped() {
        const { field } = this.refs;
        const names = field.value
            .split(',')
            .map(x => x.trim().toLowerCase())
            .filter(Boolean);
        field.value = '';
        if (!names.length) return;
        const t = this.own();
        t.removed = (t.removed || []).filter(x => !names.includes(x));
        t.extra = [...new Set([...(t.extra || []), ...names])];
    }

    /** A click beside the tags: into the field. */
    toField(e) {
        if (e.target === e.currentTarget) this.refs.field.focus();
    }

    restore(e) {
        const t = this.own();
        t.removed = (t.removed || []).filter(x => x !== e.detail);
    }

    own() {
        if (!mp.model.tags) mp.model.tags = { extra: [], removed: [] };
        return mp.model.tags;
    }
}
