// <g-release-notes releases={list}>: release notes, newest first – each version, then what it asks you to do, what's
// new, changed and fixed, a line each (one with a link opens that place in the app). The list is
// features/update/releases.js notesView (Settings' Update box, What's new).
import { Component, prop, format } from '../../core/ui/component/component.js';

export class ReleaseNotes extends Component {
    releases = prop([]);

    get rows() {
        return (this.releases || []).map(r => ({
            ...r,
            heading: format(this.labels.version, { version: r.version }),
            sections: r.sections.map(s => ({ ...s, heading: this.labels[`kind_${s.kind}`], cls: `kind k-${s.kind}` })),
        }));
    }
}
