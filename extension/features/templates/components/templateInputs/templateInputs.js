// <g-template-inputs>: the model template's inputs – what you fill in on each model (a yes / no, a text, a longer text,
// lines of your own; on the model's Description tab, with the section that uses it) and the template's text reads as
// a variable: each with its name, its kind and its default (what a model that hasn't set it gets).
// ../../template-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { mt, setInput, addInput, removeInput } from '../../template-data.js';

const KINDS = ['yesno', 'text', 'longtext', 'lines'];

export class TemplateInputs extends Component {
    mt = mt;

    get rows() {
        return (mt.t?.inputs || []).map(i => ({
            id: i.id,
            label: i.label,
            kind: this.labels[`kind_${i.kind}`],
            isYes: i.kind === 'yesno',
            isText: i.kind === 'text',
            isLong: i.kind === 'longtext',
            yes: !!i.default,
            text: typeof i.default === 'string' ? i.default : '',
            rule: i.when ? format(this.labels.byFiles, { rule: i.when }) : i.auto ? this.labels.bySleeves : '',
        }));
    }

    get kinds() {
        return KINDS.map(k => ({ key: k, name: this.labels[`kind_${k}`], sub: this.labels[`kindHint_${k}`] }));
    }

    rename(e, { r }) {
        setInput(r.id, { label: e.currentTarget.value });
    }

    setYes(e, { r }) {
        setInput(r.id, { default: e.currentTarget.checked });
    }

    setText(e, { r }) {
        setInput(r.id, { default: e.currentTarget.value });
    }

    add(e) {
        addInput(e.detail, this.labels.newInput);
    }

    drop(e, { r }) {
        removeInput(r.id);
    }
}
