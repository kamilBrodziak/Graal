// <g-privacy-toggle>: the sidebar's Privacy button – an open eye, or while it's on a crossed-out one on the accent colour
// (Settings › Features has the same switch). While it's on, prices, totals and orders aren't shown anywhere
// (app/features.js); the data itself doesn't change. With Orders & prices turned off there's nothing to hide: no button.
import { Component } from '../../../core/ui/component/component.js';
import { rs, features } from '../../reactive-state.js';
import { saveSettings } from '../../state.js';

export class PrivacyToggle extends Component {
    static sheets = ['../foot.css'];

    get shown() {
        return features().orders;
    }

    get on() {
        return features().privacy;
    }

    get pressed() {
        return String(this.on);
    }

    get cls() {
        return this.on ? 'fb on' : 'fb';
    }

    get icon() {
        return this.on ? 'eyeOff' : 'eye';
    }

    get hint() {
        return this.on ? this.labels.hintOn : this.labels.hintOff;
    }

    flipPrivacy() {
        rs.settings.features = { ...rs.settings.features, privacy: !this.on };
        saveSettings();
    }
}
