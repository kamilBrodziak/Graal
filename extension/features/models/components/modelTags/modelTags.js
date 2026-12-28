// <g-model-tags>: the Tags & notes tab – the tags are made by themselves (the game's names + common insert tags; filled
// chips), plus yours (outlined), the most important first (the game, its insert tags, yours); × removes either kind
// (Restore brings a removed one back: removing one lets the next move up); MakerWorld takes the first 10, Printables
// all of them, spaces written as _. Private notes are never published.
import { Component, format } from '../../../../core/ui/component/component.js';
import { buildTags, TAG_LIMITS } from '../../../../core/text.js';

const MW = TAG_LIMITS.makerworld;
import { mp } from '../../model-data.js';

export class ModelTags extends Component {
    static sheets = ['../model.css'];
    mp = mp;

    get tags() {
        return mp.model.tags || { extra: [], removed: [] };
    }

    get chips() {
        const t = this.tags;
        const extra = new Set(t.extra || []);
        return buildTags(mp.model.game, { ...t, site: 'makerworld', max: 999 }).map((name, i) => ({
            key: name,
            name,
            cls: ['chip', extra.has(name) ? 'mine' : 'gen', i >= MW ? 'off' : ''].filter(Boolean).join(' '),
            hint: i >= MW ? format(this.labels.overLimit, { max: MW }) : '',
        }));
    }

    get counter() {
        const n = this.chips.length;
        const p = buildTags(mp.model.game, { ...this.tags, site: 'printables', max: 999 }).length;
        return format(this.labels.counter, { n: Math.min(n, MW), max: MW, p });
    }

    get counterCls() {
        return this.chips.length > MW ? 'small over' : 'small muted';
    }

    get removed() {
        return (this.tags.removed || []).map(name => ({ key: name, name }));
    }

    dropTag(e, { c }) {
        const t = this.own();
        t.removed = [...(t.removed || []), c.name];
        t.extra = (t.extra || []).filter(x => x !== c.name);
    }

    addTag(e) {
        if (e.key !== 'Enter' || !e.currentTarget.value.trim()) return;
        const t = this.own();
        for (const name of e.currentTarget.value
            .split(',')
            .map(x => x.trim().toLowerCase())
            .filter(Boolean)) {
            t.removed = (t.removed || []).filter(x => x !== name);
            if (!(t.extra || []).includes(name)) t.extra = [...(t.extra || []), name];
        }
        e.currentTarget.value = '';
    }

    restore(e, { r }) {
        const t = this.own();
        t.removed = (t.removed || []).filter(x => x !== r.name);
    }

    setNotes(e) {
        mp.model.privateNotes = e.currentTarget.value;
    }

    own() {
        if (!mp.model.tags) mp.model.tags = { extra: [], removed: [] };
        return mp.model.tags;
    }
}
