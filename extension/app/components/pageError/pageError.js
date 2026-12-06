// <g-page-error error={message}> / <g-page-error model-id={id}>: what the MyGrail tab shows instead of a page – a page
// that failed to draw (app.js) or a model that isn't there (#/model/<id> of a removed model: model-page.js).
import { Component, prop, format } from '../../../core/ui/component/component.js';

export class PageError extends Component {
    error = prop('');
    modelId = prop('');

    get failedText() {
        return format(this.labels.failed, { error: this.error });
    }

    get notFound() {
        return format(this.labels.notFound, { id: this.modelId });
    }
}
