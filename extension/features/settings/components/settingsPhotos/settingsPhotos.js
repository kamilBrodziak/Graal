// <g-settings-photos what="models | sell">: what's kept when you edit a photo (features/models/photo-edits.js MODES) – a
// setting of its own for your models' photos (Settings › Publishing) and for sale offers' (Settings › Portals).
import { Component, prop } from '../../../../core/ui/component/component.js';
import { rs } from '../../../../app/reactive-state.js';
import { MODES } from '../../../models/photo-edits.js';
import { persist } from '../../settings-data.js';

export class SettingsPhotos extends Component {
    what = prop('models');

    get heading() {
        return this.labels[`heading_${this.what}`];
    }

    get note() {
        return this.what === 'models' ? this.labels.convert : this.labels.portals;
    }

    get options() {
        const now = rs.settings.photoEdits[this.what];
        return MODES.map(id => ({ id, on: id === now, name: `photos-${this.what}`, label: this.labels[`mode_${id}`], hint: this.labels[`hint_${id}`] }));
    }

    pick(e, { o }) {
        rs.settings.photoEdits[this.what] = o.id;
        persist();
    }
}
