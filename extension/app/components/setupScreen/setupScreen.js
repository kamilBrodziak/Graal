// <g-setup-screen setup={…}>: the first start and the screens around the folders and profiles – choose the Graal
// folder (one for every profile), then a profile there or a new one (its name is its folder's: unique, whatever the
// case), then for a new profile the parts of Graal you'll use (Settings › Features) and its models folder or skip it
// (without Models there's no models folder: Start). The sidebar's New profile opens the profile step, with the way back.
// Reconnecting after a restart (Chrome forgets folder access): each folder with its state, one Allow access. `setup` is
// app/setup.js's reactive state: { mode, step, config, models, profiles, current, newName, problem, features, busy,
// and its actions }.
import { Component, prop, format } from '../../../core/ui/component/component.js';

export class SetupScreen extends Component {
    setup = prop();

    get firstRun() {
        return this.setup.mode === 'setup';
    }

    get onProfile() {
        return this.setup.step === 'profile';
    }

    get onParts() {
        return this.setup.step === 'parts';
    }

    /** The sidebar's New profile (a profile is open): the profiles, not a first start. */
    get fromApp() {
        return this.onProfile && Boolean(this.setup.current);
    }

    get heading() {
        return this.fromApp ? this.labels.profiles : this.labels.setUp;
    }

    get intro() {
        return this.fromApp ? this.labels.profilesIntro : this.labels.setUpHint;
    }

    get configChosen() {
        return this.setup.config.ok;
    }

    get showModels() {
        return this.onParts && this.setup.features.myModels;
    }

    get profileName() {
        return this.setup.current;
    }

    get hasProfiles() {
        return this.setup.profiles.length > 0;
    }

    get profileRows() {
        return this.setup.profiles.map(name => ({ name, open: name === this.setup.current, cls: name === this.setup.current ? 'pick open' : 'pick' }));
    }

    get backText() {
        return format(this.labels.backTo, { name: this.setup.current });
    }

    get hasModels() {
        return Boolean(this.setup.models.name);
    }

    get configDot() {
        return this.setup.config.ok ? 'dot ok' : 'dot warn';
    }

    get modelsDot() {
        return this.setup.models.ok ? 'dot ok' : 'dot warn';
    }

    get configBadge() {
        return this.setup.config.ok ? 'badge ok' : 'badge warn';
    }

    get modelsBadge() {
        return this.setup.models.ok ? 'badge ok' : 'badge warn';
    }

    get configState() {
        return this.setup.config.ok ? this.labels.allowed : this.labels.needsAccess;
    }

    get modelsState() {
        return this.setup.models.ok ? this.labels.allowed : this.labels.needsAccess;
    }

    chooseConfig() {
        this.setup.chooseConfig();
    }

    skipModels() {
        this.setup.skipModels();
    }

    chooseModels() {
        this.setup.chooseModels();
    }

    pickProfile(e, { p }) {
        if (!p.open) this.setup.pickProfile(p.name);
        else this.setup.back();
    }

    typeName(e) {
        this.setup.newName = e.target.value;
        this.setup.problem = '';
    }

    nameKey(e) {
        if (e.key === 'Enter') this.setup.createProfile();
    }

    createProfile() {
        this.setup.createProfile();
    }

    back() {
        this.setup.back();
    }

    setOrders(e) {
        this.setup.setFeature('orders', e.detail);
    }

    setSell(e) {
        this.setup.setFeature('sell', e.detail);
    }

    setModels(e) {
        this.setup.setFeature('myModels', e.detail);
    }

    setOthers(e) {
        this.setup.setFeature('models', e.detail);
    }

    allowAccess() {
        this.setup.allow();
    }

    chooseAgain() {
        this.setup.chooseAgain();
    }
}
