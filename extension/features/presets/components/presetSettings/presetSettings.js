// <g-preset-settings>: Settings › Materials, your presets and your 3MFs – the printer and print settings for all of
// them, another filament in one's place, whether a copy of each 3MF is kept before it's updated, and what the last update did.
import { Component, format } from '../../../../core/ui/component/component.js';
import { rs } from '../../../../app/reactive-state.js';
import { persist } from '../../../settings/settings-data.js';
import { canSlice, sl } from '../../../slicing/slicing.js';
import { busy } from '../../../../core/async.js';
import { removeBackups } from '../../backups.js';
import { loadKept, pr, readAllPresets } from '../../presets-data.js';

export class PresetSettings extends Component {
    static css = false;
    static uses = {
        'g-preset-pick': '../presetPick/presetPick.js',
        'g-preset-map': '../presetMap/presetMap.js',
        'g-preset-summary': '../presetSummary/presetSummary.js',
        'g-slice-button': '../../../slicing/components/sliceButton/sliceButton.js',
    };
    removing = false;

    get shown() {
        return canSlice;
    }

    get idle() {
        return !sl.running;
    }

    get backup() {
        return rs.settings.presetBackup !== false;
    }

    get readNote() {
        return pr.read ? format(this.labels.read, { when: new Date(pr.read).toLocaleString() }) : this.labels.notRead;
    }

    get problem() {
        return sl.running ? '' : sl.problem;
    }

    get lastText() {
        return pr.last ? format(this.labels.last, { when: new Date(pr.last.at).toLocaleDateString() }) : '';
    }

    get hasNames() {
        return !!Object.keys(pr.names).length;
    }

    get summing() {
        return pr.showLast && !!pr.last;
    }

    get none() {
        return [];
    }

    connectedCallback() {
        loadKept();
    }

    read() {
        readAllPresets();
    }

    setBackup(e) {
        rs.settings.presetBackup = e.currentTarget.checked;
        persist();
    }

    removeCopies() {
        busy(this, 'removing', removeBackups);
    }

    openLast() {
        pr.showLast = true;
    }
}
