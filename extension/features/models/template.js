// Description templates (versioned) and rendering a model into the HTML both sites accept, or into
// BBCode for the forum. Texts can be translated (lib/lang.js); rendering takes { lang, site }.
// The parts are in template/; this file re-exports what the rest of the extension uses.
export {
  PUBLISH_SITES,
  showsOn,
  DEFAULT_FORUM_TITLE,
  AUTO_VARS,
  SECTION_KINDS,
  PREVIEWS,
  pvSiteOf,
  newSection,
  freeSectionId,
  hasForumSections,
  addForumSections,
  forumSections,
  defaultTemplate,
} from "./template/defaults.js";
export {
  emptyModel,
  sectionState,
  itemDefault,
  itemOn,
  buildVars,
  itemSource,
  itemText,
  sectionTextFor,
  plansFor,
  planVars,
  planLine,
} from "./template/model.js";
export {
  renderBlocks,
  blocksToHtml,
  blocksToBBCode,
  renderDescription,
  renderBBCode,
  titleFor,
} from "./template/render.js";
export { untranslated, templateTexts } from "./template/translations.js";
export {
  expansionLine,
  expansionItems,
  enabledExpansions,
  enabledUpgrades,
  upgradeItems,
} from "./template/expansions.js";
export { lintModel, upgradeModel } from "./template/upgrade.js";
export { withoutTranslations, onlyTranslationsDiffer, copyTranslations, escape } from "./template/copies.js";
