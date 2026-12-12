// <g-profile-switch>: the sidebar's profile, under Graal's name – a button with the open profile's name, its list the
// other profiles (one picked: every Graal tab opens again on it) and New profile… (the setup screen's profile step,
// #/profiles). Nothing before a profile is open (the setup screen).
import { Component } from '../../../core/ui/component/component.js';
import { profiles, openProfile } from '../../profiles.js';

const NEW = '+new';

export class ProfileSwitch extends Component {
    get shown() {
        return Boolean(profiles.current);
    }

    get label() {
        return `👤 ${profiles.current} ▾`;
    }

    get items() {
        const others = profiles.all.filter(name => name !== profiles.current).map(name => ({ key: name, name }));
        return [...others, { key: NEW, name: this.labels.newProfile }];
    }

    pickProfile(e) {
        if (e.detail === NEW) location.hash = '#/profiles';
        else openProfile(e.detail);
    }
}
