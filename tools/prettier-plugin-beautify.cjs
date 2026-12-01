/**
 * Prettier plugin that formats component templates (.html next to a component's .js) with js-beautify instead of
 * Prettier's own HTML printer (the same as the optimize repo's tools/prettier-plugin-lwc-beautify.js).
 *
 * Prettier puts every attribute of an element that does not fit on one line on a line of its own. js-beautify's
 * `aligned-multiple` mode keeps several attributes per line and wraps only when a line would overflow, aligning the
 * continuation lines under the first attribute. The width comes from Prettier's `printWidth`, the indent from
 * `tabWidth` (.prettierrc.json). js-beautify does not validate markup: core/ui/component/template.js rejects a
 * malformed template when the component is defined (and in tests/component.test.js).
 */
const { html: beautifyHtml } = require('js-beautify');

const AST_FORMAT = 'template-beautify';

const BEAUTIFY_OPTIONS = {
    wrap_attributes: 'aligned-multiple',
    preserve_newlines: true,
    max_preserve_newlines: 1,
    inline_custom_elements: false,
    end_with_newline: true,
    templating: ['none'],
};

module.exports = {
    parsers: {
        'template-beautify': {
            astFormat: AST_FORMAT,
            parse: text => ({ type: 'root', text }),
            locStart: () => 0,
            locEnd: node => node.text.length,
        },
    },
    printers: {
        [AST_FORMAT]: {
            print: (path, options) =>
                beautifyHtml(path.node.text, {
                    ...BEAUTIFY_OPTIONS,
                    indent_size: options.tabWidth,
                    indent_char: options.useTabs ? '\t' : ' ',
                    wrap_line_length: options.printWidth,
                }),
        },
    },
};
