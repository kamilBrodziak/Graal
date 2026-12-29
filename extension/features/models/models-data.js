// What the Models page's components share: your models (raw, read through dataVersion: state.models isn't reactive),
// the view kept while the app is open (tab, search, sort, filters – models-filters.js –, the Statistics tab's choices), the cards' cover
// thumbnails, and the numbers' formats.
import { reactive } from '../../core/vendor/reactivity.js';
import { state, thumbUrl, modelTemplate } from '../../app/state.js';
import { templateChanged } from './sections/render.js';
import { dataVersion } from '../../app/reactive-state.js';
import { emptyFilters } from '../../core/filters.js';
import { FILTERS } from './filters.js';
import { STAT_SITES, statsOf, monthsUp } from './stats.js';

export const lib = reactive({
    tab: 'models',
    q: '',
    sort: 'modified',
    /** filter id -> its value (filters.js) */
    filters: emptyFilters(FILTERS),
    // Statistics: published in (a year or "all"), which sites, what the ranking sorts by
    year: 'all',
    sites: 'both',
    rank: 'downloads',
});

/** Your models; reading it re-renders after bumpData() (a save, a Sync). */
export const models = () => (dataVersion.value, state.models);

export const SORTS = ['modified', 'published', 'siteUpdated', 'created', 'title', 'downloads', 'likes', 'makes', 'perMonth'];

/** It has a link on that site. */
export const on = (m, site) => !!m.published?.[site]?.url;

/** A count over both sites (0 without numbers). */
export const total = (m, key) => STAT_SITES.reduce((a, site) => a + (statsOf(m, site)?.[key] || 0), 0);
/** Downloads per month since each site's publish date, both sites. */
export const perMonth = m => STAT_SITES.reduce((a, site) => a + (statsOf(m, site) ? (statsOf(m, site).downloads || 0) / monthsUp(m, site) : 0), 0);
export const hasNumbers = m => STAT_SITES.some(site => statsOf(m, site));
export const isDraft = m => !on(m, 'printables') && !on(m, 'makerworld');
/** A model with its own text for a section whose text in the template changed since (its page says which). */
export const outdated = m => (modelTemplate()?.sections || []).some(sec => templateChanged(m, sec));

/** Cover thumbnails by model id (read once per visit: the page clears it, an editor may have changed one). */
export const thumbs = reactive(new Map());
export function thumbOf(id) {
    if (!thumbs.has(id)) {
        thumbs.set(id, '');
        thumbUrl(id).then(u => thumbs.set(id, u));
    }
    return thumbs.get(id);
}

const numberFmt = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
/** 12 345 */
export const num = n => numberFmt.format(Math.round(n || 0));
/** 12k, 1.2k, 980 (on the cards) */
export const short = n => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(Math.round(n || 0)));
/** The site colours (app/tokens.css) for bars. */
export const SITE_COLOR = { printables: 'var(--color-printables)', makerworld: 'var(--color-makerworld)' };
