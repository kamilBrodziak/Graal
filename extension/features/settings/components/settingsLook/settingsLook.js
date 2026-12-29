// <g-settings-look>: Settings › Look – Graal light, dark or as the system. core/ui/theme.js shows it, in every open page
// and panel of Graal's.
import { Component } from '../../../../core/ui/component/component.js';
import { THEMES } from '../../../../app/settings.js';
import { shareTheme } from '../../../../app/state.js';
import { rs } from '../../../../app/reactive-state.js';
import { persist } from '../../settings-data.js';

export class SettingsLook extends Component {
    get options() {
        return THEMES.map(id => ({ id, on: id === rs.settings.theme, label: this.labels[`theme_${id}`], hint: this.labels[`hint_${id}`] }));
    }

    pick(e, { o }) {
        rs.settings.theme = o.id;
        shareTheme();
        persist();
    }
}
