// <g-settings-accounts>: Settings › Accounts – your Printables user id and MakerWorld handle (Sync reads your listings
// there; Import published models… turns them into models) and BoardGameGeek: your username (in the config folder) and
// the API token (this browser only: chrome.storage, never the config folder), shown on request. The sites only with
// Models turned on (Settings › Features).
import { Component } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { bggToken, setBggToken } from '../../../../app/state.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { persist } from '../../settings-data.js';

export class SettingsAccounts extends Component {
    static uses = { 'g-bgg-credit': '../../../../app/components/bggCredit/bggCredit.js' };
    token = '';
    tokenShown = false;
    tokenNote = '';

    /** The parts of Graal turned on (Settings › Features): their settings show. */
    get on() {
        return features();
    }

    get s() {
        return rs.settings;
    }

    get sites() {
        return [
            { key: 'printablesUserId', label: this.labels.printablesId, placeholder: this.labels.printablesIdPlaceholder, value: this.s.printablesUserId },
            { key: 'makerworldHandle', label: this.labels.mwHandle, placeholder: this.labels.mwHandlePlaceholder, value: this.s.makerworldHandle },
        ];
    }

    get tokenType() {
        return this.tokenShown ? 'text' : 'password';
    }

    connectedCallback() {
        bggToken().then(t => {
            this.token = t;
            this.tokenNote = t ? this.labels.tokenSaved : this.labels.noToken;
        });
    }

    setSite(e, { f }) {
        this.s[f.key] = e.currentTarget.value.trim();
        persist();
    }

    setBggUser(e) {
        this.s.bggUsername = e.currentTarget.value.trim();
        persist();
    }

    async saveToken(e) {
        const t = e.currentTarget.value.trim();
        await setBggToken(t);
        this.token = t;
        this.tokenNote = t ? this.labels.tokenSaved : this.labels.tokenRemoved;
        toast(this.labels.tokenToast);
    }

    showToken() {
        this.tokenShown = !this.tokenShown;
    }
}
