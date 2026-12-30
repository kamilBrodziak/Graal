// <g-settings-features>: Settings › Features – parts of Graal you turn on (app/features.js): Orders & prices, Selling, Buying,
// Other people's inserts and My models (your own; under it: Tips, Slicing) – separate, each on its own –, Privacy (also the sidebar's 👁); a part
// turned off only hides – its data stays, and shows again when it's turned on. Then the rich editor on phpBB forums
// (features/forum-editor): the switch (its right-click items show while it's on), under it how long a quoted post may
// be before a reply puts it in a spoiler, and the forums it works on, each of which you can take off. The forums are chrome.storage `forumProfiles` (the app copies them to forums.json).
import { Component, format } from '../../../../core/ui/component/component.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { activeForums, removeForum } from '../../../forum-editor/profiles.js';
import { MIN_QUOTE_SPOILER } from '../../../forum-editor/quote-reply.js';
import { canSlice } from '../../../slicing/progress.js';
import { persist } from '../../settings-data.js';

export class SettingsFeatures extends Component {
    forums = [];
    onStorage = null;

    get on() {
        return features();
    }

    /** The script is a Windows one: nothing to turn on elsewhere. */
    get canSlice() {
        return canSlice;
    }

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

    setOrders(e) {
        this.setFeature({ orders: e.detail });
    }

    setSell(e) {
        this.setFeature({ sell: e.detail });
    }

    setBuy(e) {
        this.setFeature({ buy: e.detail });
    }

    setTips(e) {
        this.setFeature({ tips: e.detail });
    }

    setSlicing(e) {
        this.setFeature({ slicing: e.detail });
    }

    setModels(e) {
        this.setFeature({ models: e.detail });
    }

    setMyModels(e) {
        this.setFeature({ myModels: e.detail });
    }

    setPrivacy(e) {
        this.setFeature({ privacy: e.detail });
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

    setFeature(change) {
        rs.settings.features = { ...rs.settings.features, ...change };
        persist();
    }

    async readForums() {
        const { forumProfiles } = await chrome.storage.local.get('forumProfiles');
        this.forums = activeForums(forumProfiles);
    }
}
