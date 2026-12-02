// <g-settings-languages>: Settings › Languages – the language MyGrail itself is shown in (the components' labels), the
// languages your texts are translated into besides English (rename, remove: the translations stay in your files; add
// one from the list or any other by its code) and the language each site gets (its preview tab, Publish).
import { Component, format } from '../../../../core/ui/component/component.js';
import { confirmModal } from '../../../../core/ui/dom.js';
import { BASE, LANGS, KNOWN_LANGS } from '../../../../core/lang.js';
import { UI_LANGUAGES, setLanguage } from '../../../../core/ui/component/labels.js';
import { PUBLISH_SITES } from '../../../models/template.js';
import { rs } from '../../../../app/reactive-state.js';
import { persist, languagesChanged } from '../../settings-data.js';

export class SettingsLanguages extends Component {
    uiLanguages = UI_LANGUAGES;
    adding = false;
    newCode = '';
    newName = '';

    get appLanguage() {
        return rs.settings.uiLanguage || 'en';
    }

    get langs() {
        return (rs.settings.languages || [])
            .filter(l => l.id && l.id !== BASE)
            .map(l => ({ key: l.id, l, code: l.id.toUpperCase(), label: l.label || '', removeHint: format(this.labels.removeHint, { lang: l.label || l.id }) }));
    }

    get used() {
        return new Set([BASE, ...(rs.settings.languages || []).map(l => l.id)]);
    }

    get addable() {
        const used = this.used;
        return KNOWN_LANGS.filter(k => !used.has(k.id)).map(k => ({ id: k.id, label: `${k.label} (${k.id})` }));
    }

    /** A code typed for "Other": two or three letters, not one you have already. */
    get codeOk() {
        return /^[a-z]{2,3}$/.test(this.newCode) && !this.used.has(this.newCode);
    }

    get codeNote() {
        if (!this.newCode || this.codeOk) return '';
        return this.used.has(this.newCode) ? this.labels.codeTaken : this.labels.codeBad;
    }

    get sites() {
        this.langs; // LANGS follows them (languagesChanged), but isn't reactive: reading them re-renders after a change
        const options = LANGS.map(l => ({ id: l.id, label: l.label }));
        return PUBLISH_SITES.map(site => ({ key: site.id, label: site.label, value: rs.settings.langs[site.id], options }));
    }

    setAppLanguage(e) {
        rs.settings.uiLanguage = e.currentTarget.value;
        setLanguage(rs.settings.uiLanguage);
        persist();
    }

    rename(e, { r }) {
        r.l.label = e.currentTarget.value.trim() || r.l.id;
        languagesChanged();
        persist();
    }

    async drop(e, { r }) {
        const ok = await confirmModal(format(this.labels.removeConfirm, { lang: r.label || r.l.id, code: r.code }), {
            title: this.labels.removeTitle,
            ok: this.labels.remove,
            cancel: this.labels.cancel,
        });
        if (!ok) return;
        const list = rs.settings.languages;
        list.splice(
            list.findIndex(l => l.id === r.l.id),
            1
        );
        languagesChanged(); // a site that used it goes back to English
        persist();
    }

    pickAdd(e) {
        const id = e.currentTarget.value;
        e.currentTarget.value = '';
        if (!id) return;
        if (id === '?') {
            this.adding = true;
            return;
        }
        this.addLang(id, KNOWN_LANGS.find(k => k.id === id)?.label || id);
    }

    typeCode(e) {
        this.newCode = e.currentTarget.value.trim().toLowerCase();
    }

    typeName(e) {
        this.newName = e.currentTarget.value;
    }

    addOther() {
        if (!this.codeOk) return;
        this.addLang(this.newCode, this.newName.trim() || this.newCode.toUpperCase());
        this.cancelOther();
    }

    cancelOther() {
        this.adding = false;
        this.newCode = '';
        this.newName = '';
    }

    setSiteLang(e, { site }) {
        rs.settings.langs[site.key] = e.currentTarget.value;
        persist();
    }

    addLang(id, label) {
        rs.settings.languages.push({ id, label });
        languagesChanged();
        persist();
    }
}
