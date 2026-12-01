// <g-switch-toggle checked={on} label={text} hint={text} onchange={handler}>: an on/off switch with its label.
// Flipping it fires `change` (detail: true / false); the parent stores the value and passes it back as `checked`.
import { Component, prop } from '../../core/ui/component/component.js';

export class SwitchToggle extends Component {
    checked = prop(false);
    label = prop('');
    hint = prop('');
    disabled = prop(false);

    flip(e) {
        e.stopPropagation();
        this.dispatch('change', e.currentTarget.checked);
    }
}
