// <g-stats-spending>: the Stats page's Spending tab (Orders & prices on) – what you spent (in total, over time, per
// shop, kind and currency, the biggest purchases), what your games cost per play and per hour (the best and worst
// value, the plays still needed to reach your target per play, the games never played) and what your sales brought.
// Every amount is in your main currency and hidden while privacy is on.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { priv } from '../../../../app/reactive-state.js';
import { spendTotals, byShop, byKind, byCurrency, biggest } from '../../spending.js';
import { valueTotals, valueRanking, toTarget, unplayed } from '../../value.js';
import { perYear, perMonth } from '../../tally.js';
import { figures, money, count, columnsOf, modeOf, isShown, view, playTarget, setPlayTarget, sales, gameLink, currency } from '../../stats-data.js';
import { formatMoney } from '../../../games/costs.js';
import { syncNote } from '../../../../app/bgg-sync.js';

const TOP = 10;
const compact = v => priv(`${Number(v).toLocaleString(undefined, { notation: 'compact', maximumFractionDigits: 1 })}`);
const tile = (id, k, v, s = '') => ({ id, k, v, s });

export class StatsSpending extends Component {
    static css = false;
    static sheets = ['../stats.css'];

    get cards() {
        const all = [this.totals, this.overTime, this.shops, this.kinds, this.currencies, this.biggest, this.valueTotals, this.ranking, this.target, this.unplayed, this.sold].filter(Boolean);
        return all.filter(c => view.customize || isShown(c.id));
    }

    get noneShown() {
        return !this.cards.length;
    }

    get list() {
        return figures().purchases;
    }

    get noPrices() {
        return this.list.length ? '' : this.labels.noPrices;
    }

    get totals() {
        const L = this.labels;
        const t = spendTotals(this.list);
        return {
            id: 'spend_totals',
            size: 'wide',
            heading: L.totals,
            hint: L.totalsHint,
            empty: this.noPrices,
            tiles: [
                tile('total', L.spent, money(t.total, t.exact ? '' : '≈ '), format(L.purchases, { n: count(t.count) })),
                tile('average', L.averagePurchase, money(t.average)),
                tile('discount', L.discounts, money(t.discount)),
                tile('shipping', L.shipping, money(t.shipping)),
            ],
        };
    }

    get overTime() {
        const L = this.labels;
        const modes = ['years', 'months'];
        const mode = modeOf('spend_time', modes);
        const rows =
            mode === 'months'
                ? perMonth(
                      this.list,
                      p => p.date,
                      p => p.amount
                  )
                : perYear(
                      this.list,
                      p => p.date,
                      p => p.amount
                  );
        const undated = this.list.filter(p => !p.date).length;
        return {
            id: 'spend_time',
            size: 'wide',
            heading: L.overTime,
            hint: L.overTimeHint,
            modes: modes.map(id => ({ id, label: L[`mode_${id}`] })),
            mode,
            note: undated ? format(L.undated, { n: count(undated) }) : '',
            empty: this.noPrices || (rows.length ? '' : L.noDates),
            columns: columnsOf(rows, (v, short) => (short ? compact(v) : money(v))),
        };
    }

    get shops() {
        const L = this.labels;
        const rows = byShop(this.list).slice(0, TOP);
        return {
            id: 'spend_shops',
            heading: L.shops,
            hint: L.shopsHint,
            empty: this.noPrices,
            lists: [{ id: 'shops', rows: rows.map(r => ({ key: r.key || '-', name: r.key || L.noOrder, sub: format(L.items, { n: count(r.count) }), value: r.value, text: money(r.value) })) }],
        };
    }

    get kinds() {
        const L = this.labels;
        const m = figures().materials;
        const rows = [...byKind(this.list), { key: 'sleeves', value: m.sleeves, count: 0 }, { key: 'insert', value: m.insert, count: 0 }].filter(r => r.value > 0).sort((a, b) => b.value - a.value);
        return {
            id: 'spend_kinds',
            heading: L.kinds,
            hint: L.kindsHint,
            empty: this.noPrices,
            lists: [
                {
                    id: 'kinds',
                    rows: rows.map(r => ({ key: r.key, name: L[`kind_${r.key}`], sub: r.count ? format(L.items, { n: count(r.count) }) : L.estimated, value: r.value, text: money(r.value) })),
                },
            ],
        };
    }

    get currencies() {
        const L = this.labels;
        const cur = currency();
        const rows = byCurrency(this.list);
        if (rows.length < 2 && rows[0]?.key === cur) return null;
        return {
            id: 'spend_currencies',
            heading: L.currencies,
            hint: L.currenciesHint,
            empty: this.noPrices,
            lists: [
                {
                    id: 'currencies',
                    rows: rows.map(r => ({ key: r.key, name: r.key, sub: r.key === cur ? '' : priv(formatMoney(r.original, r.key)), value: r.value, text: money(r.value) })),
                },
            ],
        };
    }

    get biggest() {
        const L = this.labels;
        return {
            id: 'spend_biggest',
            heading: L.biggest,
            empty: this.noPrices,
            lists: [
                {
                    id: 'biggest',
                    rows: biggest(this.list, TOP).map(p => ({
                        key: p.key,
                        name: p.name,
                        sub: [L[`kind_${p.what}`], fmtDate(p.date)].filter(Boolean).join(' · '),
                        value: p.amount,
                        text: money(p.amount),
                    })),
                },
            ],
        };
    }

    get values() {
        return figures().values;
    }

    get valueTotals() {
        const L = this.labels;
        const v = valueTotals(this.values);
        return {
            id: 'value_totals',
            heading: L.perPlay,
            hint: L.perPlayHint,
            empty: v.games ? '' : L.noPlayedPriced,
            note: figures().playsRead ? '' : syncNote('plays', L.playsUnread),
            tiles: [
                tile('perPlay', L.aPlay, money(v.perPlay), format(L.ofPlays, { n: count(v.plays) })),
                // (no hours to divide by while only the plays' number is known)
                ...(figures().playsRead ? [tile('perHour', L.anHour, v.hours ? money(v.perHour) : '–', v.hours ? format(L.ofHours, { n: count(Math.round(v.hours)) }) : L.noTime)] : []),
                tile('cost', L.playedCost, money(v.cost), format(L.ofGames, { n: count(v.games) })),
            ],
        };
    }

    get ranking() {
        const L = this.labels;
        const modes = figures().playsRead ? ['play', 'hour'] : ['play'];
        const mode = modeOf('value_rank', modes);
        const ranked = valueRanking(this.values, mode);
        const rowOf = g => ({
            key: g.item.id,
            name: g.item.name,
            link: gameLink(g.item),
            sub: format(L.playsOf, { n: count(g.plays), cost: money(g.cost) }),
            value: g.value,
            text: format(mode === 'hour' ? L.perHourOf : L.perPlayOf, { v: money(g.value) }),
        });
        return {
            id: 'value_rank',
            heading: L.ranking,
            hint: L.rankingHint,
            modes: modes.map(id => ({ id, label: L[`per_${id}`] })),
            mode,
            empty: ranked.length ? '' : mode === 'hour' ? L.noTime : L.noPlayedPriced,
            lists: [
                { id: 'best', head: L.bestValue, rows: ranked.slice(0, TOP).map(rowOf) },
                // the worst don't repeat the best: with few games played, only the ones past the best
                {
                    id: 'worst',
                    head: L.worstValue,
                    rows: ranked
                        .slice(Math.max(TOP, ranked.length - TOP))
                        .reverse()
                        .map(rowOf),
                },
            ],
        };
    }

    get target() {
        const L = this.labels;
        const target = playTarget();
        const rows = target ? toTarget(this.values, target) : [];
        return {
            id: 'value_target',
            heading: L.target,
            hint: L.targetHint,
            input: { value: target ?? '', label: format(L.targetLabel, { currency: currency() }), placeholder: '10', set: setPlayTarget },
            lists: target
                ? [
                      {
                          id: 'target',
                          empty: L.allUnder,
                          rows: rows.slice(0, TOP).map(g => ({
                              key: g.item.id,
                              name: g.item.name,
                              link: gameLink(g.item),
                              sub: g.plays ? format(L.nowPerPlay, { v: money(g.perPlay) }) : L.neverPlayed,
                              value: g.needed,
                              text: format(L.morePlays, { n: count(g.needed) }),
                          })),
                      },
                  ]
                : [],
            note: target ? (rows.length > TOP ? format(L.andMore, { n: count(rows.length - TOP) }) : '') : L.setTarget,
        };
    }

    get unplayed() {
        const L = this.labels;
        const u = unplayed(this.values);
        return {
            id: 'value_unplayed',
            heading: L.unplayed,
            hint: L.unplayedHint,
            empty: u.count ? '' : L.allPlayed,
            tiles: [
                tile('count', L.unplayedGames, count(u.count), format(L.ofOwned, { n: count(this.values.length) })),
                tile('cost', L.unplayedCost, money(u.cost), format(L.priced, { n: count(u.priced) })),
            ],
            cols: 2,
            lists: [
                {
                    id: 'unplayed',
                    rows: u.games
                        .filter(g => g.cost > 0)
                        .slice(0, TOP)
                        .map(g => ({ key: g.item.id, name: g.item.name, link: gameLink(g.item), value: g.cost, text: money(g.cost) })),
                },
            ],
        };
    }

    get sold() {
        const s = sales();
        if (!s) return null;
        const L = this.labels;
        const spent = spendTotals(this.list).total;
        return {
            id: 'spend_sold',
            heading: L.sold,
            hint: L.soldHint,
            empty: s.count ? '' : L.noSales,
            tiles: [
                tile('sold', L.soldFor, money(s.sold), format(L.copies, { n: count(s.count) })),
                tile('paid', L.paidForSold, money(s.paid)),
                tile('diff', s.gain >= 0 ? L.gained : L.lost, money(Math.abs(s.gain))),
                tile('net', L.netSpent, money(spent - s.sold), L.netHint),
            ],
        };
    }
}
