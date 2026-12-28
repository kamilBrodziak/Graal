// <g-menu-flip>: the small arrow beside Graal's name – the sidebar narrow (larger icons only) or wide (icons and names):
// app/menu.js.
import { Component } from '../../../core/ui/component/component.js';
import { menu, flipMenu } from '../../menu.js';

export class MenuFlip extends Component {
    get hint() {
        return menu.narrow ? this.labels.makeWide : this.labels.makeNarrow;
    }

    get icon() {
        return menu.narrow ? 'right' : 'left';
    }

    flip() {
        flipMenu();
    }
}
