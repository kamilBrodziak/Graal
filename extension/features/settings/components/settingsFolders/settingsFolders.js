// <g-settings-folders>: Settings › Folders – the Graal folder (one for every profile: a folder each, and the NBP rates
// they share; change it), the open profile (its name is its folder's: renamed together; deleted to the Graal folder's
// trash/ after a question; read its data from disk again)
// and its models folder (the one your model folders live in: only photos you edit or convert are written), with a warning when the models folder was set
// to the config folder. The models folder shows with Models or Selling turned on (Settings › Features): an offer's
// photos can be in it too. With Models on, the inserts folder: other people's inserts' photos and files are saved in it
// (a folder each, by game), apart from your own models.
import { Component, format } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { nameProblem, listProfiles } from '../../../../core/data/profiles.js';
import { state, pickConfigFolder, pickModelsRoot, pickInsertsRoot, reloadModels } from '../../../../app/state.js';
import { openProfile, renameOpenProfile, deleteOpenProfile, problemText } from '../../../../app/profiles.js';
import { ui, refreshFolders } from '../../settings-data.js';
import { features } from '../../../../app/reactive-state.js';

export class SettingsFolders extends Component {
    ui = ui;
    newName = '';
    problem = '';
    busy = false;
    askingDelete = false;

    get modelsUsed() {
        const f = features();
        return f.myModels || f.sell;
    }

    get modelsName() {
        return ui.modelsName || this.labels.notSet;
    }

    get insertsUsed() {
        return features().models;
    }

    get insertsName() {
        return ui.insertsName || this.labels.notSet;
    }

    get nameValue() {
        return this.newName || ui.profile;
    }

    get deleteText() {
        return format(this.labels.deleteAsk, { name: ui.profile });
    }

    get deletePoints() {
        return [this.labels.deleteWhere, this.labels.deleteAfter];
    }

    async changeRoot() {
        try {
            await pickConfigFolder();
            // the same profile in the folder chosen, or the list of its profiles
            await openProfile(state.profile);
        } catch (e) {
            if (e.name !== 'AbortError') toast(e.message, 'error');
        }
    }

    typeName(e) {
        this.newName = e.target.value;
        this.problem = '';
    }

    nameKey(e) {
        if (e.key === 'Enter') this.rename();
    }

    async rename() {
        const name = this.newName.trim();
        if (!name || name === ui.profile) return;
        const problem = nameProblem(name, await listProfiles(state.rootHandle), ui.profile);
        this.problem = problemText(problem);
        if (problem) return;
        this.busy = true;
        try {
            await renameOpenProfile(name);
        } catch (e) {
            this.busy = false;
            if (e.name === 'ProfileName') this.problem = problemText(e.problem);
            else toast(format(this.labels.cantRename, { error: e.message }), 'error');
        }
    }

    askDelete() {
        this.askingDelete = true;
    }

    cancelDelete() {
        this.askingDelete = false;
    }

    async deleteProfile() {
        this.askingDelete = false;
        this.busy = true;
        try {
            await deleteOpenProfile();
        } catch (e) {
            this.busy = false;
            toast(format(this.labels.cantDelete, { error: e.message }), 'error');
        }
    }

    async reload() {
        await reloadModels();
        toast(format(this.labels.reloaded, { n: state.models.length }));
    }

    async changeInserts() {
        try {
            await pickInsertsRoot();
            await refreshFolders();
        } catch (e) {
            if (e.name !== 'AbortError') toast(e.message, 'error');
        }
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
