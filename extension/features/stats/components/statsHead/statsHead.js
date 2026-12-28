// <g-stats-head active="stats">: the top of the Stats pages – their name and the switch between the Statistics (#/stats),
// your Plays one by one (#/stats/plays) and the Posts written from them (#/stats/posts: features/posts) – with what's put inside it at the right end.
import { Component, prop } from '../../../../core/ui/component/component.js';

const PAGES = { stats: '#/stats', plays: '#/stats/plays', posts: '#/stats/posts' };

export class StatsHead extends Component {
    active = prop('stats');

    get tabs() {
        return Object.keys(PAGES).map(id => ({ id, label: this.labels[`side_${id}`] }));
    }

    pickTab(e) {
        location.hash = PAGES[e.detail];
    }
}
