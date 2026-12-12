// <g-settings-folders>: Settings › Folders – the config folder (Graal's data: models, templates, your collection;
// change it, read the models from disk again) and the models folder (the one your model folders live in: only read),
// with a warning when the models folder was set to the config folder. The models folder shows with Models or Selling
// turned on (Settings › Features): an offer's photos can be in it too.
import { Component, format } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { state, pickConfigFolder, pickModelsRoot, reloadModels } from '../../../../app/state.js';
import { ui, refreshFolders, redrawPage } from '../../settings-data.js';
import { features } from '../../../../app/reactive-state.js';

export class SettingsFolders extends Component {
    ui = ui;

    get modelsUsed() {
        const f = features();
        return f.myModels || f.sell;
    }

    get modelsName() {
        return ui.modelsName || this.labels.notSet;
    }

    async changeConfig() {
        try {
            await pickConfigFolder();
            toast(this.labels.configChanged);
            redrawPage();
        } catch (e) {
            if (e.name !== 'AbortError') toast(e.message, 'error');
        }
    }

    async reload() {
        await reloadModels();
        toast(format(this.labels.reloaded, { n: state.models.length }));
    }

    async changeModels() {
        try {
            await pickModelsRoot();
            await refreshFolders();
        } catch (e) {
            if (e.name !== 'AbortError') toast(e.message, 'error');
        }
    }
}
