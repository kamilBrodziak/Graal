// <g-setup-screen setup={…}>: the first start (choose the config folder, then the models folder or skip it) and
// reconnecting after a restart (Chrome forgets folder access: each folder with its state, one Allow access). `setup`
// is app/setup.js's reactive state: { mode, config: { name, ok }, models: { name, ok }, busy, and its actions }.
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

    allowAccess() {
        this.setup.allow();
    }

    chooseAgain() {
        this.setup.chooseAgain();
    }
}
