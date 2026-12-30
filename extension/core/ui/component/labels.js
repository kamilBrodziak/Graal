// @ts-check
// Components' labels: the UI text of a component in every language, in <name>.labels.json next to it –
// { "en": { "importCsv": "Import CSV…" }, "pl": { "importCsv": "Importuj CSV…" } }. English is complete; another
// language may miss keys (English shows). The template reads {labels.importCsv}, the class this.labels.importCsv;
// the engine loads the file when either does (component.js). The language is the app's (Settings › App language):
// setLanguage() changes it and every component showing labels re-renders.
import { ref } from '../../vendor/reactivity.js';

/** The languages the UI is translated into (Settings › App language). */
export const UI_LANGUAGES = [
    { id: 'en', label: 'English' },
    { id: 'pl', label: 'Polski' },
];

const language = ref('en');
/** Show the UI in this language (an id of UI_LANGUAGES; anything else: English). */
export const setLanguage = id => (language.value = UI_LANGUAGES.some(l => l.id === id) ? id : 'en');
export const currentLanguage = () => language.value;

/**
 * A component's labels as one object: labels.key is the text in the current language (English when it's missing
 * there; "[key]" when English has none either – structure.test.js keeps that from happening). `key in labels` says
 * whether there's one: a label that only some cases have (`field_${f}_${kind}`, else `field_${f}`).
 * @param {Record<string, Record<string, string>>} data the labels file
 * @param {string} file named in a warning about a missing label
 * @returns {Record<string, string>}
 */
export function labelsOf(data, file) {
    return new Proxy(
        {},
        {
            get(_, key) {
                // (symbols, the framework's own checks such as the templates' "__v_isRef", and "then", which `await`
                // looks for (moduleLabels returns the labels from an async function): not labels)
                if (typeof key !== 'string' || key.startsWith('__') || key === 'then') return undefined;
                const text = data[language.value]?.[key] ?? data.en?.[key];
                if (text !== undefined) return text;
                console.warn(`${file}: no label "${key}"`);
                return `[${key}]`;
            },
            has(_, key) {
                return typeof key === 'string' && (data[language.value]?.[key] ?? data.en?.[key]) !== undefined;
            },
        }
    );
}

/**
 * The labels of a module that isn't a component but shows text (a toast, a confirm): <module>.labels.json next to it,
 * the same format, following the app language the same way. At the top of the module:
 * `const labels = await moduleLabels(import.meta.url);`, then labels.key / format(labels.key, { … }).
 * @param {string} url the module's import.meta.url
 * @returns {Promise<Record<string, string>>}
 */
export async function moduleLabels(url) {
    const file = url.replace(/\.js$/, '.labels.json');
    // a JSON module: the same in the extension's pages and in Node (the unit tests import pure modules with labels)
    const { default: data } = await import(file, { with: { type: 'json' } });
    return labelsOf(data, file.split('/').pop() || '');
}

/**
 * A label with values: format("{n} of {total} games", { n: 3, total: 10 }) -> "3 of 10 games". A name without a
 * value stays as it is. `{n|play|plays}` is the word for that number: format("{n} {n|play|plays}", { n: 1 }) -> "1 play".
 * @param {string} text @param {Record<string, any>} values
 */
export const format = (text, values) =>
    text.replace(/\{(\w+)(?:\|([^|{}]*)\|([^|{}]*))?\}/g, (m, k, one, many) => {
        if (!(k in values)) return m;
        if (many === undefined) return String(values[k]);
        return String(values[k]) === '1' ? one : many;
    });
