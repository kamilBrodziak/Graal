// <g-preset-changes items={changes} pickable>: what an update changes in a 3MF, by printer, print settings and filament:
// each setting, before and after. pickable: with a checkbox each, writing `on` into the change.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { ON_PURPOSE } from '../../project.js';

/** "top_solid_infill_flow_ratio" as the slicers word it, near enough. */
export const settingName = key =>
    key.charAt(0).toUpperCase() +
    key
        .slice(1)
        .replaceAll('_', ' ')
        .replace(/ gcode$/, ' G-code');

/** A value short enough to read; G-code and other long texts aren't shown. */
const brief = (text, labels) => (text === '' ? labels.empty : text.length > 60 || text.includes('\\n') || text.includes('\n') ? labels.longText : text);

export class PresetChanges extends Component {
    items = prop([]);
    pickable = prop(false);

    get groups() {
        const { labels } = this;
        const shown = this.items.filter(c => !c.added);
        const heads = [...new Set(shown.map(c => `${c.kind}|${c.slot}`))];
        return heads.map(head => {
            const [kind, slot] = head.split('|');
            return {
                head,
                name: kind === 'filament' ? format(labels.filament, { n: Number(slot) + 1 }) : labels[kind],
                rows: shown
                    .filter(c => `${c.kind}|${c.slot}` === head)
                    .sort((a, b) => ON_PURPOSE.has(b.key) - ON_PURPOSE.has(a.key))
                    .map(c => ({ c, id: c.key, name: settingName(c.key), from: brief(c.from, labels), to: brief(c.to, labels), purpose: this.pickable && ON_PURPOSE.has(c.key) })),
            };
        });
    }

    get addedNote() {
        const n = this.items.filter(c => c.added).length;
        return n ? format(this.labels.added, { n }) : '';
    }

    pick(e, { r }) {
        r.c.on = e.currentTarget.checked;
    }
}
