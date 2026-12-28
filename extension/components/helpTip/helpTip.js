// <g-help-tip text={note}>: a small ? that shows a note under it while it's pointed at or focused – for a note that
// needn't be on screen all the time. It opens towards the left (the icon sits at a row's right end).
import { Component, prop } from '../../core/ui/component/component.js';

export class HelpTip extends Component {
    text = prop('');
}
