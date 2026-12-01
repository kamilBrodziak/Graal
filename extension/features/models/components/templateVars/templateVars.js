// <g-template-vars>: the Variables tab – your variables (a name used in texts as {{name}}, the label a model's Numbers
// tab shows, a default value in the language edited), and the automatic ones each model's files fill in.
import { Component, format } from '../../../../core/ui/component/component.js';
import { langLabel, BASE } from '../../../../core/lang.js';
import { AUTO_VARS } from '../../template.js';
import { tp, keyOf } from '../../template-data.js';

export class TemplateVars extends Component {
    static sheets = ['../model.css'];
    tp = tp;

    get canEdit() {
        return !tp.readOnly;
    }

    get usage() {
        return format(this.labels.usage, { name: '{{name}}', optional: '{{name?}}' });
    }

    get autos() {
        return AUTO_VARS.map(a => ({ code: `{{${a.id}}}`, hint: this.labels[`auto_${a.id}`] || a.label }));
    }

    get defaultHead() {
        return tp.lang === BASE ? this.labels.default : format(this.labels.defaultIn, { lang: langLabel(tp.lang) });
    }

    get rows() {
        return (tp.t.vars || []).map(v => ({ key: keyOf(v), v, fieldKey: `tvar:${v.id}` }));
    }

    rename(e, { r }) {
        r.v.id = e.currentTarget.value.replace(/\W/g, '');
    }

    relabel(e, { r }) {
        r.v.label = e.currentTarget.value;
    }

    removeVar(e, { r }) {
        const list = tp.t.vars;
        list.splice(list.indexOf(r.v), 1);
    }

    addVar() {
        tp.t.vars = tp.t.vars || [];
        tp.t.vars.push({ id: `var${tp.t.vars.length + 1}`, label: '', default: '' });
    }
}
