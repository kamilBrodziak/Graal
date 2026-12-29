// <g-settings-publish>: Settings › Publishing – the page Publish opens on each site (Printables' new model, MakerWorld's
// upload, the reply in your forum topic), each with ↺ back to the default when you've changed it, and your forum user
// name (Find my posts then only takes yours); your tip link.
import { Component } from '../../../../core/ui/component/component.js';
import { rs } from '../../../../app/reactive-state.js';
import { DEFAULT_SETTINGS } from '../../../../app/settings.js';
import { namesTips } from '../../../models/tips.js';
import { persist } from '../../settings-data.js';

const SITES = ['printables', 'makerworld', 'forum'];

export class SettingsPublish extends Component {
    get s() {
        return rs.settings;
    }

    get pages() {
        const urls = this.s.publishUrls;
        return SITES.map(site => ({
            key: site,
            label: this.labels[`page_${site}`],
            hint: site === 'forum' ? this.labels.forumPageHint : '',
            value: urls[site] || '',
            def: DEFAULT_SETTINGS.publishUrls[site],
            changed: (urls[site] || '') !== DEFAULT_SETTINGS.publishUrls[site],
        }));
    }

    get tipHint() {
        return this.s.tipUrl && !namesTips(this.s.tipUrl) ? this.labels.tipUrlPlain : this.labels.tipUrlHint;
    }

    setPage(e, { p }) {
        this.s.publishUrls[p.key] = e.currentTarget.value.trim() || p.def;
        persist();
    }

    resetPage(e, { p }) {
        this.s.publishUrls[p.key] = p.def;
        persist();
    }

    setForumUser(e) {
        this.s.forumUser = e.currentTarget.value.trim();
        persist();
    }

    setTipUrl(e) {
        const v = e.currentTarget.value.trim();
        this.s.tipUrl = v && !/^[a-z][a-z0-9+.-]*:/i.test(v) ? `https://${v}` : v;
        persist();
    }
}
