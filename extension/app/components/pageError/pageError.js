// <g-page-error error={message}> / <g-page-error model-id={id}> / <g-page-error feature={id}>: what the Graal tab shows
// instead of a page – a page that failed to draw (app.js), a model that isn't there (#/model/<id> of a removed model:
// model-page.js) or a page of a part of Graal that's turned off (app.js: Settings › Features, app/features.js).
import { Component, prop, format } from '../../../core/ui/component/component.js';

export class PageError extends Component {
    error = prop('');
    modelId = prop('');
    feature = prop('');

    get failedText() {
        return format(this.labels.failed, { error: this.error });
    }

    get featureOff() {
        return format(this.labels.featureOff, { feature: this.labels[`feature_${this.feature}`] });
    }

    get notFound() {
        return format(this.labels.notFound, { id: this.modelId });
    }
}
