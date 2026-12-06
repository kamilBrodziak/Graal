// <g-prepare-screen job={…}>: #/prepare – the tab a site panel opens when it can't read the folders itself. One line
// and a bar while the publish job is built, then: folder access to allow, a failure to retry, or done (the tab goes
// back to the site). `job` is app/prepare.js's reactive state: { found, modelId, modelTitle, status, text, run }.
import { Component, prop, format } from '../../../core/ui/component/component.js';

export class PrepareScreen extends Component {
    job = prop();

    get missing() {
        return !this.job.found;
    }

    get working() {
        return this.job.status === 'working';
    }

    get needsAccess() {
        return this.job.status === 'access';
    }

    get failed() {
        return this.job.status === 'failed';
    }

    get failedText() {
        return format(this.labels.couldNot, { why: this.job.text });
    }

    get stepText() {
        return this.job.text || this.labels.starting;
    }

    get modelHref() {
        return `#/model/${encodeURIComponent(this.job.modelId)}`;
    }

    allow() {
        this.job.run();
    }

    retry() {
        this.job.run();
    }
}
