// <g-template-portals>: the sell offer and list post templates' Portals – the text style for portals that take plain
// text (headings in capitals, plain or underlined; the headings' icons; the bullet), then each portal you sell on: what
// it is (Settings › Portals), its own text style or the template's, and its own title patterns (empty: the
// template's), in the language picked. Which sections a portal gets is each section's "Shows on". ../../template-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { LANGS, langLabel } from '../../../../core/lang.js';
import { rs } from '../../../../app/reactive-state.js';
import { activePortals } from '../../../sell/portals.js';
import { HEADING_STYLES, BULLETS, DEFAULT_STYLE } from '../../../sell/template/defaults.js';
import { TEMPLATE_KINDS } from '../../../sell/template/kinds.js';
import { mt, changed } from '../../template-data.js';

export class TemplatePortals extends Component {
    static sheets = ['../../../models/components/model.css', '../../../sell/components/sell-editor.css'];
    mt = mt;

    get headingStyles() {
        return HEADING_STYLES.map(id => ({ id, label: this.labels[`headings_${id}`] }));
    }

    get bullets() {
        return BULLETS.map(b => ({ id: b, label: b }));
    }

    get langTabs() {
        return LANGS.map(l => ({ id: l.id, label: langLabel(l.id) }));
    }

    get main() {
        return this.styleRow(mt.t.style || DEFAULT_STYLE);
    }

    get portals() {
        return activePortals(
            rs.portals,
            LANGS.map(l => l.id)
        );
    }

    get noPortals() {
        return !this.portals.length;
    }

    get cards() {
        const spec = TEMPLATE_KINDS[mt.kind] || TEMPLATE_KINDS.sell;
        return this.portals.map(p => {
            const own = this.ownOf(p.id);
            return {
                id: p.id,
                own,
                name: p.name,
                facts: [this.labels[`format_${p.format}`], p.langs.map(langLabel).join(' + '), this.labels[`delivery_${p.delivery}`], p.titleMax ? format(this.labels.titleMax, { n: p.titleMax }) : '']
                    .filter(Boolean)
                    .join(' · '),
                plain: p.format === 'text',
                ownStyle: !!own.style,
                style: own.style ? this.styleRow(own.style) : null,
                titles: spec.titles.map(({ id, field }) => ({ id, field, label: this.labels[`type_${id}`], key: `ptitle:${p.id}:${field}`, placeholder: String(mt.t[field] || '') })),
            };
        });
    }

    pickLang(e) {
        mt.lang = e.detail;
    }

    setHeadings(e) {
        this.styleOf().headings = e.currentTarget.value;
        changed();
    }

    setIcons(e) {
        this.styleOf().icons = e.detail;
        changed();
    }

    setBullet(e) {
        this.styleOf().bullet = e.detail;
        changed();
    }

    setOwnStyle(e, { c }) {
        if (e.detail) c.own.style = { ...(mt.t.style || DEFAULT_STYLE) };
        else delete c.own.style;
        changed();
    }

    setPortalHeadings(e, { c }) {
        c.own.style.headings = e.currentTarget.value;
        changed();
    }

    setPortalIcons(e, { c }) {
        c.own.style.icons = e.detail;
        changed();
    }

    setPortalBullet(e, { c }) {
        c.own.style.bullet = e.detail;
        changed();
    }

    edited() {
        changed();
    }

    /** A portal's own settings in the template (the page gives every portal one: template-data.js openTemplate). */
    ownOf(id) {
        return mt.t.portals?.[id] || {};
    }

    /** The template's own style, made when first changed. */
    styleOf() {
        mt.t.style ||= { ...DEFAULT_STYLE };
        return mt.t.style;
    }

    styleRow(style) {
        return { headings: style.headings || DEFAULT_STYLE.headings, icons: style.icons !== false, bullet: style.bullet || DEFAULT_STYLE.bullet };
    }
}
