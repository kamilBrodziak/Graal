// <g-game-names>: the Names tab – one row per item (the game, its expansions and upgrades, the games put under it with
// theirs, its bundles), one column per
// language of yours (Settings › Languages); each name is a <g-name-cell>.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { LANGS, BASE } from '../../../../core/lang.js';
import { tabOf, pricesOn } from '../../view.js';
import { isExtra, isBundle, kidsOf, familyBundles, kindKey } from '../../games-data.js';

/** Where your name for it is kept (nameCell.js). */
const nameKind = x => (isExtra(x) || isBundle(x) ? 'extra' : x.type === 'expansion' ? 'expansion' : 'game');

export class GameNames extends Component {
    static css = false;
    static sheets = ['../games.css'];
    item = prop();
    kind = prop();

    get langs() {
        return LANGS.filter(l => l.id !== BASE);
    }

    get rows() {
        const it = this.item;
        const game = this.kind === 'game';
        const rows = [
            [it, game ? format(this.labels.baseGame, { name: it.name }) : it.name, null],
            ...(game ? kidsOf(it) : []).map(k => [k, k.name, it]),
            ...(game && tabOf().edit && pricesOn() ? familyBundles(it).map(b => [b, format(this.labels.bundle, { name: b.name }), null]) : []),
        ];
        return rows.map(([x, label, base]) => ({
            key: x.id,
            it: x,
            label,
            base,
            nameKind: nameKind(x),
            kindText: this.labels[`kind_${isBundle(x) ? 'bundle' : kindKey(x, isExtra(x))}`],
        }));
    }
}
