// <g-icon name="games">: a small line drawing in the text's colour (the sidebar's pages and buttons). It says nothing by
// itself: the button or link around it has the words (or a title). A new one: its path here, on a 24 × 24 grid.
import { Component, prop } from '../../core/ui/component/component.js';

const PATHS = {
    // a die showing five
    games: 'M6 3.5h12A2.5 2.5 0 0 1 20.5 6v12a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18V6A2.5 2.5 0 0 1 6 3.5zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
    // a box in 3D
    models: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
    // a tray with compartments
    inserts: 'M3.5 5h17v14h-17zM10 5v14M10 12h10.5M15.5 12v7',
    stats: 'M4 20h16M7 16v-5M12 16V5M17 16V9',
    // a receipt
    orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9.5 8h5M9.5 12h5',
    // a price tag
    market: 'M3.5 4.5v7l9 9 8-8-9-9h-7zM8 8.5h.01',
    templates: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
    // sliders
    settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM9 15a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
    log: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
    eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
    eyeOff: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM4 20L20 4',
    // a cup of coffee
    tip: 'M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3v2.5M12.5 3v2.5',
    sync: 'M20 12a8 8 0 0 1-14.5 4.6M4 12a8 8 0 0 1 14.5-4.6M18.5 3.5v4h-4M5.5 20.5v-4h4',
    profile: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20.5c.5-4 3.5-6 7.5-6s7 2 7.5 6',
    left: 'M15 5l-7 7 7 7',
    right: 'M9 5l7 7-7 7',
    // an arrow out of a box
    open: 'M10 5H5v14h14v-5M14 4h6v6M20 4l-9 9',
    // a painter's palette
    palette: 'M12 3a9 9 0 1 0 0 18c1.6 0 2-1.1 1.5-2.3-.6-1.4.3-2.7 1.9-2.7H18a3 3 0 0 0 3-3c0-5.6-4-10-9-10zM7.2 12.5h.01M9 8h.01M14 7.2h.01M17 10.5h.01',
    // an arrow up from a tray
    upload: 'M12 15V4M7.5 8.5L12 4l4.5 4.5M4 15v5h16v-5',
    // a pencil
    edit: 'M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5l3.5 3.5',
    trash: 'M4.5 7h15M9 7V4h6v3M6.5 7l1 13.5h9l1-13.5M10 11v6M14 11v6',
    check: 'M5 12.5l4.5 4.5L19 7',
    close: 'M6 6l12 12M18 6L6 18',
    // a wand with sparks
    wand: 'M4 20L14.5 9.5M17 3v4M15 5h4M20 11v3M18.5 12.5h3M9 3.5v3M7.5 5h3',
};

export class Icon extends Component {
    name = prop('');

    get path() {
        return PATHS[this.name] || '';
    }
}
