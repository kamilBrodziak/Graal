// <g-forum-recognise>: the window the right-click item "use the rich editor on this forum" opens. A phpBB forum:
// "Use the rich editor here" asks Chrome for access to its pages (your click), saves the forum (chrome.storage
// `forumProfiles`, the app copies it to forums.json) and puts the editor in the page you were on. A forum already
// on: "Stop using it here". Anything else: only phpBB forums are supported for now.
import { Component, format } from '../../../../core/ui/component/component.js';
import { addForum, removeForum } from '../../profiles.js';

export class ForumRecognise extends Component {
    found = null;
    active = false;
    refused = false;

    get state() {
        const f = this.found;
        if (!f) return 'loading';
        if (f.error) return 'unreadable';
        if (!f.phpbb) return 'notPhpbb';
        return this.active ? 'active' : 'phpbb';
    }

    get isPhpbb() {
        return format(this.labels.isPhpbb, { name: this.found?.name || '', host: this.found?.host || '' });
    }

    get isActive() {
        return format(this.labels.isActive, { host: this.found?.host || '' });
    }

    connectedCallback() {
        this.readPage();
    }

    async turnOn() {
        const f = this.found;
        const ok = await chrome.permissions.request({ origins: [`${f.origin}/*`] });
        if (!ok) {
            this.refused = true;
            return;
        }
        const { forumProfiles } = await chrome.storage.local.get('forumProfiles');
        await chrome.storage.local.set({ forumProfiles: addForum(forumProfiles || {}, f, new Date().toISOString()) });
        await chrome.runtime.sendMessage({ type: 'forumEditorOn', tabId: f.tabId });
        window.close();
    }

    async turnOff() {
        const { forumProfiles } = await chrome.storage.local.get('forumProfiles');
        await chrome.storage.local.set({ forumProfiles: removeForum(forumProfiles || {}, this.found.host, new Date().toISOString()) });
        window.close();
    }

    shut() {
        window.close();
    }

    /** What background.js found on the page you right-clicked, and whether that forum is on already. */
    async readPage() {
        const { forumRecognise, forumProfiles } = await chrome.storage.local.get(['forumRecognise', 'forumProfiles']);
        const p = forumRecognise?.host ? forumProfiles?.[forumRecognise.host] : null;
        this.active = !!p && !p.removed;
        this.found = forumRecognise || { error: true };
    }
}
