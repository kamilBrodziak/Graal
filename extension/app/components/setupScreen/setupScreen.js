// <g-setup-screen setup={…}>: the first start (choose the config folder, then the parts of Graal you'll use – Settings ›
// Features – and the models folder or skip it; without Models there's no models folder: Start) and
// reconnecting after a restart (Chrome forgets folder access: each folder with its state, one Allow access). `setup`
// is app/setup.js's reactive state: { mode, config: { name, ok }, models: { name, ok }, features, busy, and its actions }.
import { Component, prop } from '../../../core/ui/component/component.js';

export class SetupScreen extends Component {
    setup = prop();

    get firstRun() {
        return this.setup.mode === 'setup';
    }

    get configChosen() {
        return this.setup.config.ok;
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

    chooseModels() {
        this.setup.chooseModels();
    }

    skipModels() {
        this.setup.skipModels();
    }

    setOrders(e) {
        this.setup.setFeature('orders', e.detail);
    }

    setSell(e) {
        this.setup.setFeature('sell', e.detail);
    }

    setModels(e) {
        this.setup.setFeature('models', e.detail);
    }

    allowAccess() {
        this.setup.allow();
    }

    chooseAgain() {
        this.setup.chooseAgain();
    }
}
