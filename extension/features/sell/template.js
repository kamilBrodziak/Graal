// Sell templates (versioned, like the description template): the offer template – the sections an offer's
// description is made of, the titles for each offer type, a text style for portals without formatting, rendering an
// offer for a portal – and the list post template (several offers in one post: template/list.js), rendered the same way.
// The parts are in template/; this file re-exports what the rest of the extension uses.
export {
  OFFER_TYPES,
  TITLE_FIELDS,
  TITLE_PARTS,
  SELL_KINDS,
  KIND_FIELDS,
  ITEM_KINDS,
  MULTILINE,
  CONTROLLED_RULES,
  EXCHANGE_MODES,
  HEADING_STYLES,
  BULLETS,
  DEFAULT_STYLE,
  OFFER_VARS,
  newSellSection,
  freeSellId,
  freeItemId,
  defaultSellTemplate,
  upgradeSellTemplate,
  forType,
} from "./template/defaults.js";
export {
  sellBlocks,
  sellTitle,
  renderOffer,
  formatBlocks,
  blocksToText,
  plainInline,
  styleFor,
  langHeading,
  listTitle,
} from "./template/render.js";
export { sellTemplateTexts, TITLE_KEYS } from "./template/texts.js";
export { SAMPLE_IDS, SAMPLE_VARS, sampleOffer, sampleList } from "./template/samples.js";
export { LIST_KINDS, LIST_VARS, LINE_VARS, defaultListTemplate, upgradeListTemplate } from "./template/list.js";
export { TEMPLATE_KINDS, TEMPLATE_KIND_IDS, kindOf, titleKeysOf } from "./template/kinds.js";
