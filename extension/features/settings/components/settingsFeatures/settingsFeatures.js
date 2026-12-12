// <g-settings-features>: Settings › Features – parts of Graal you turn on. For now the rich editor on phpBB forums
// (features/forum-editor): the switch (its right-click items show while it's on), under it how long a quoted post may
// be before a reply puts it in a spoiler, and the forums it works on, each of which you can take off. The forums are chrome.storage `forumProfiles` (the app copies them to forums.json).
import { Component, format } from '../../../../core/ui/component/component.js';
import { rs } from '../../../../app/reactive-state.js';
import { activeForums, removeForum } from '../../../forum-editor/profiles.js';
import { MIN_QUOTE_SPOILER } from '../../../forum-editor/quote-reply.js';
import { persist } from '../../settings-data.js';

export class SettingsFeatures extends Component {
    forums = [];
    onStorage = null;

    get forumEditor() {
        return !!rs.settings.features?.forumEditor;
    }

    get quoteSpoilerOver() {
        return rs.settings.features?.quoteSpoilerOver ?? 1500;
    }

    get rows() {
        return this.forums.map(p => {
            const taught = Object.keys(p.taught || {}).length;
            return { key: p.host, name: p.name || p.host, host: p.host, taught: taught ? format(this.labels.taught, { n: taught }) : '' };
        });
    }

    get hasForums() {
        return this.forums.length > 0;
    }

    connectedCallback() {
        this.onStorage = (ch, area) => area === 'local' && ch.forumProfiles && this.readForums();
        chrome.storage.onChanged.addListener(this.onStorage);
        this.readForums();
    }

    disconnectedCallback() {
        chrome.storage.onChanged.removeListener(this.onStorage);
    }

    setForumEditor(e) {
        rs.settings.features = { ...rs.settings.features, forumEditor: e.detail };
        persist();
    }

    /** Any number of characters from 100 up (less is taken as 100). */
    setQuoteSpoiler(e) {
        const n = Math.max(MIN_QUOTE_SPOILER, Math.round(Number(e.currentTarget.value)) || MIN_QUOTE_SPOILER);
        e.currentTarget.value = String(n);
        rs.settings.features = { ...rs.settings.features, quoteSpoilerOver: n };
        persist();
    }

    async takeOff(e, { r }) {
        const { forumProfiles } = await chrome.storage.local.get('forumProfiles');
        await chrome.storage.local.set({ forumProfiles: removeForum(forumProfiles || {}, r.host, new Date().toISOString()) });
    }

    async readForums() {
        const { forumProfiles } = await chrome.storage.local.get('forumProfiles');
        this.forums = activeForums(forumProfiles);
    }
}
