// <g-whats-new releases={list}>: once after MyGrail was updated – what changed in each version since the one you had
// (features/update/update-data.js afterUpdate), over the page. What a version asks you to do is in the Log too. Fires
// `close` (app.js takes it off the page).
import { Component, prop, format } from '../../../core/ui/component/component.js';

export class WhatsNew extends Component {
    releases = prop([]);
    onKey = null;

    get heading() {
        return format(this.labels.heading, { version: this.releases[0]?.version || '' });
    }

    get hasAction() {
        return this.releases.some(r => r.sections.some(s => s.kind === 'action'));
    }

    connectedCallback() {
        this.onKey = e => e.key === 'Escape' && this.done();
        document.addEventListener('keydown', this.onKey);
    }

    disconnectedCallback() {
        document.removeEventListener('keydown', this.onKey);
    }

    done() {
        document.removeEventListener('keydown', this.onKey);
        this.dispatch('close');
    }
}
