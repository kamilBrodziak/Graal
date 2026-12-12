// <g-settings-version>: Settings' top right – the version running, and when GitHub has a newer release, Update to
// it: what it brings (and asks of you), then the files written into MyGrail's folder and MyGrail started again. With
// no update: when it last looked, Check now. What it shares with What's new: features/update/update-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { upd, hasUpdate, pendingNotes, needsAction, checkForUpdate, installUpdate } from '../../../update/update-data.js';

export class SettingsVersion extends Component {
    upd = upd;

    get versionText() {
        return format(this.labels.version, { version: upd.current });
    }

    get hasUpdate() {
        return hasUpdate();
    }

    get updateText() {
        return format(this.labels.updateTo, { version: upd.latest?.version || '' });
    }

    get notes() {
        return pendingNotes();
    }

    get needsAction() {
        return needsAction();
    }

    get installText() {
        return upd.installing ? this.labels.updating : format(this.labels.install, { version: upd.latest?.version || '' });
    }

    get statusText() {
        if (upd.checking) return this.labels.checking;
        if (!upd.repo) return '';
        return upd.checkedAt ? format(this.labels.upToDate, { at: fmtDate(upd.checkedAt) }) : '';
    }

    /** A failed check (a failed update shows in its own box). */
    get checkError() {
        return !!upd.error && !hasUpdate();
    }

    get canInstall() {
        return !upd.installing && !!upd.latest?.zip;
    }

    connectedCallback() {
        checkForUpdate();
    }

    install() {
        installUpdate();
    }

    checkNow() {
        checkForUpdate({ force: true });
    }
}
