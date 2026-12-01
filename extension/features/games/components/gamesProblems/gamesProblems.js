// <g-games-problems>: the ⚠ Problems tab – entries the other tabs can't show (what they point at is gone) or that count
// twice (problems.js), each with its fix: saved at once and logged; the file before it is in backups/.
import { Component } from '../../../../core/ui/component/component.js';
import { state, saveBgg } from '../../../../app/state.js';
import { bumpData } from '../../../../app/reactive-state.js';
import { view } from '../../view.js';
import { raw, problems } from '../../games-data.js';

export class GamesProblems extends Component {
    static css = false;

    get list() {
        return problems().map((p, i) => ({ key: `${i}:${p.text}`, p }));
    }

    get info() {
        return this.list.length ? this.labels.info : this.labels.nothingToFix;
    }

    async fix(e, { x }) {
        x.p.fix.apply(raw());
        await saveBgg();
        await state.store.log('fix', `${x.p.fix.label}: ${x.p.text}`);
        bumpData();
        if (!problems().length) view.tab = 'own';
    }
}
