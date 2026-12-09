// Sell offer templates (versioned, like the description template): the sections an offer's description is made of,
// the titles for each offer type, a text style for portals without formatting, and rendering an offer for a portal.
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
} from "./template/render.js";
export { sellTemplateTexts, TITLE_KEYS } from "./template/texts.js";
export { SAMPLE_IDS, SAMPLE_VARS, sampleOffer } from "./template/samples.js";
