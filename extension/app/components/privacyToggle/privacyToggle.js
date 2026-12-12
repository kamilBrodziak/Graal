// <g-privacy-toggle>: the sidebar's 👁 button – Privacy on / off (Settings › Features has the same switch). While it's
// on, prices, totals and orders aren't shown anywhere (app/features.js); the data itself doesn't change. With Orders &
// prices turned off there's nothing to hide: no button.
import { Component } from '../../../core/ui/component/component.js';
import { rs, features } from '../../reactive-state.js';
import { saveSettings } from '../../state.js';

export class PrivacyToggle extends Component {
    get shown() {
        return features().orders;
    }

    get on() {
        return features().privacy;
    }

    get cls() {
        return this.on ? 'priv on' : 'priv';
    }

    get text() {
        return this.on ? this.labels.hidden : this.labels.shown;
    }

    get hint() {
        return this.on ? this.labels.hintOn : this.labels.hintOff;
    }

    flipPrivacy() {
        rs.settings.features = { ...rs.settings.features, privacy: !this.on };
        saveSettings();
    }
}
