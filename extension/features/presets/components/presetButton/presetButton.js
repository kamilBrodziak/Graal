// <g-preset-button items={models}>: Update presets on the Models page – reads your slicers' presets, shows what's
// different in these models' 3MFs (<g-preset-dialog>), and after the update what it did (<g-preset-summary>).
import { Component, prop } from '../../../../core/ui/component/component.js';
import { canSlice, sl } from '../../../slicing/slicing.js';
import { openPreview, pr } from '../../presets-data.js';

export class PresetButton extends Component {
    static css = false;
    static uses = { 'g-preset-dialog': '../presetDialog/presetDialog.js', 'g-preset-summary': '../presetSummary/presetSummary.js' };
    items = prop([]);

    get shown() {
        return canSlice && !sl.running && this.items.some(m => m.files?.folder && m.files.threeMf?.length);
    }

    get previewing() {
        return !!pr.rows;
    }

    get summing() {
        return pr.showLast && !!pr.last;
    }

    openIt() {
        openPreview([...this.items]);
    }
}
