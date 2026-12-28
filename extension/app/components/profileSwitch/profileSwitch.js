// <g-profile-switch>: the sidebar's profile, its last button – the open profile's name, its list the other profiles (one
// picked: every Graal tab opens again on it) and New profile… (the setup screen's profile step, #/profiles). Nothing
// before a profile is open (the setup screen).
import { Component } from '../../../core/ui/component/component.js';
import { profiles, openProfile } from '../../profiles.js';

export class ProfileSwitch extends Component {
    static sheets = ['../foot.css'];
    profiles = profiles;

    get shown() {
        return Boolean(profiles.current);
    }

    get hint() {
        return `${profiles.current}\n${this.labels.hint}`;
    }

    get others() {
        return profiles.all.filter(name => name !== profiles.current).map(name => ({ name }));
    }

    openOther(e, { p }) {
        openProfile(p.name);
    }

    createNew() {
        location.hash = '#/profiles';
    }
}
