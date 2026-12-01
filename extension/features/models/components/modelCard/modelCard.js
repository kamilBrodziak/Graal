// <g-model-card item={model}>: one model on the Models page – its cover, game and version (✎ when it was edited after
// its last site update), title, summary, where it's published, its downloads / likes / makes on both sites, and a
// row of dates across the card: created, published, updated on a site, modified.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { currentVersion } from '../../../../core/text.js';
import { latestTemplate } from '../../../../app/state.js';
import { publishedAt, siteUpdatedAt, modifiedAt, changedSincePublished } from '../../published.js';
import { thumbOf, total, hasNumbers, isDraft, outdated, short } from '../../models-data.js';

const SITES = ['printables', 'makerworld', 'forum'];

export class ModelCard extends Component {
    item = prop();

    get href() {
        return `#/model/${encodeURIComponent(this.item.id)}`;
    }

    get thumb() {
        return thumbOf(this.item.id);
    }

    get heading() {
        return this.item.title || this.labels.untitled;
    }

    get gameLine() {
        return [this.item.game, `v${currentVersion(this.item.updates)}`].filter(Boolean).join(' · ');
    }

    get changed() {
        return changedSincePublished(this.item);
    }

    get changedHint() {
        const behind = ['printables', 'makerworld'].filter(s => this.item.published?.[s]?.url).map(s => this.labels[`site_${s}`]);
        return format(this.labels.changedHint, { date: fmtDate(modifiedAt(this.item)), sites: behind.join(', '), updated: fmtDate(siteUpdatedAt(this.item) || publishedAt(this.item)) });
    }

    get sites() {
        return SITES.filter(s => this.item.published?.[s]?.url).map(s => {
            const p = this.item.published[s];
            return {
                id: s,
                cls: `badge site-${s}`,
                label: this.labels[`site_${s}`],
                hint: format(this.labels.siteHint, { site: this.labels[`site_${s}`], date: fmtDate(p.date) || '–', updated: fmtDate(p.updated || p.date) || '–' }),
            };
        });
    }

    get draft() {
        return isDraft(this.item);
    }

    get oldTemplate() {
        return outdated(this.item);
    }

    get templateBadge() {
        return format(this.labels.templateOld, { v: this.item.templateVersion });
    }

    get templateHint() {
        return format(this.labels.templateHint, { v: latestTemplate().version });
    }

    get hasNums() {
        return hasNumbers(this.item);
    }

    get waiting() {
        return !this.draft && !this.hasNums;
    }

    get nums() {
        return ['downloads', 'likes', 'makes'].map(k => ({ id: k, v: short(total(this.item, k)), label: this.labels[`n_${k}`] }));
    }

    get dates() {
        const m = this.item;
        const pub = publishedAt(m);
        const upd = siteUpdatedAt(m);
        return [
            ['created', m.createdAt],
            ['published', pub],
            ['updated', upd && upd !== pub ? upd : ''],
            ['modified', modifiedAt(m)],
        ].map(([id, d]) => ({ id, label: this.labels[`d_${id}`], value: fmtDate(d) || '–' }));
    }
}
