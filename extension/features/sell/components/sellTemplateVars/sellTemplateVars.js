// <g-sell-template-vars>: the Variables tab – your variables (a name used in texts as {{name}}, what it is, its value
// in the language edited: your city, your wishlist link…), and the automatic ones each offer fills in.
import { Component, format } from '../../../../core/ui/component/component.js';
import { langLabel, BASE } from '../../../../core/lang.js';
import { OFFER_VARS } from '../../template.js';
import { sp, keyOf } from '../../sell-template-data.js';

export class SellTemplateVars extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    sp = sp;

    get canEdit() {
        return !sp.readOnly;
    }

    get usage() {
        return format(this.labels.usage, { name: '{{name}}', optional: '{{name?}}' });
    }

    get autos() {
        return OFFER_VARS.map(id => ({ code: `{{${id}}}`, hint: this.labels[`auto_${id}`] || id }));
    }

    get valueHead() {
        return sp.lang === BASE ? this.labels.value : format(this.labels.valueIn, { lang: langLabel(sp.lang) });
    }

    get rows() {
        return (sp.t.vars || []).map(v => ({ key: keyOf(v), v, fieldKey: `tvar:${v.id}` }));
    }

    rename(e, { r }) {
        r.v.id = e.currentTarget.value.replace(/\W/g, '');
    }

    relabel(e, { r }) {
        r.v.label = e.currentTarget.value;
    }

    removeVar(e, { r }) {
        const list = sp.t.vars;
        list.splice(list.indexOf(r.v), 1);
    }

    addVar() {
        sp.t.vars = sp.t.vars || [];
        sp.t.vars.push({ id: `var${sp.t.vars.length + 1}`, label: '', default: '' });
    }
}
