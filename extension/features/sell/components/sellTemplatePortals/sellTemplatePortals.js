// <g-sell-template-portals>: the Portals tab – the text style for portals that take plain text (headings in capitals,
// plain or underlined; the sections' icons; the bullet), then each portal you sell on: what it is (Settings ›
// Portals), its own text style or the template's, its own title patterns (empty: the template's) and which sections
// it gets.
import { Component, format } from '../../../../core/ui/component/component.js';
import { langLabel } from '../../../../core/lang.js';
import { portalAsks } from '../../portals.js';
import { HEADING_STYLES, BULLETS, DEFAULT_STYLE, OFFER_TYPES, TITLE_FIELDS } from '../../template.js';
import { sp, portals, headingText, keyOf, sectionOn, setSectionOn } from '../../sell-template-data.js';

export class SellTemplatePortals extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    sp = sp;

    get canEdit() {
        return !sp.readOnly;
    }

    get headingStyles() {
        return HEADING_STYLES.map(id => ({ id, label: this.labels[`headings_${id}`] }));
    }

    get bullets() {
        return BULLETS.map(b => ({ id: b, label: b }));
    }

    get main() {
        return this.styleRow(sp.t.style || DEFAULT_STYLE);
    }

    get noPortals() {
        return !portals().length;
    }

    get cards() {
        return portals().map(p => {
            const own = sp.t.portals?.[p.id] || {};
            return {
                id: p.id,
                p,
                own,
                name: p.name,
                facts: [this.labels[`format_${p.format}`], p.langs.map(langLabel).join(' + '), this.labels[`delivery_${p.delivery}`], p.titleMax ? format(this.labels.titleMax, { n: p.titleMax }) : '']
                    .filter(Boolean)
                    .join(' · '),
                plain: p.format === 'text',
                ownStyle: !!own.style,
                style: own.style ? this.styleRow(own.style) : null,
                titles: OFFER_TYPES.map(type => ({
                    id: type,
                    field: TITLE_FIELDS[type],
                    label: this.labels[`type_${type}`],
                    key: `ptitle:${p.id}:${TITLE_FIELDS[type]}`,
                    placeholder: String(sp.t[TITLE_FIELDS[type]] || ''),
                })),
                sections: sp.t.sections.map(sec => {
                    const asks = portalAsks(sec.kind, p);
                    return { key: keyOf(sec), sec, name: headingText(sec) || sec.id, on: sectionOn(sec, p.id) && !asks, locked: sp.readOnly || asks, hint: asks ? this.labels.asks : '' };
                }),
            };
        });
    }

    setHeadings(e) {
        this.styleOf().headings = e.currentTarget.value;
    }

    setIcons(e) {
        this.styleOf().icons = e.detail;
    }

    setBullet(e) {
        if (sp.readOnly) return;
        this.styleOf().bullet = e.detail;
    }

    setOwnStyle(e, { c }) {
        if (e.detail) c.own.style = { ...(sp.t.style || DEFAULT_STYLE) };
        else delete c.own.style;
    }

    setPortalHeadings(e, { c }) {
        c.own.style.headings = e.currentTarget.value;
    }

    setPortalIcons(e, { c }) {
        c.own.style.icons = e.detail;
    }

    setPortalBullet(e, { c }) {
        if (sp.readOnly) return;
        c.own.style.bullet = e.detail;
    }

    setSection(e, { c, s }) {
        setSectionOn(s.sec, c.id, e.detail);
    }

    /** The template's own style, made when first changed. */
    styleOf() {
        sp.t.style ||= { ...DEFAULT_STYLE };
        return sp.t.style;
    }

    styleRow(style) {
        return { headings: style.headings || DEFAULT_STYLE.headings, icons: style.icons !== false, bullet: style.bullet || DEFAULT_STYLE.bullet };
    }
}
