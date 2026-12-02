// <g-filter-chips chips={list}>: the filters that are on, each a chip with × to drop it, and "Clear all". `chips`:
// [{ id, label, text }] ("Status: Owned, Preordered"). It fires `drop` (detail: the chip's id) and `clearall`.
import { Component, prop } from '../../core/ui/component/component.js';

export class FilterChips extends Component {
    chips = prop([]);

    get any() {
        return (this.chips || []).length > 0;
    }

    dropChip(e, { c }) {
        this.dispatch('drop', c.id);
    }

    clearAll() {
        this.dispatch('clearall');
    }
}
