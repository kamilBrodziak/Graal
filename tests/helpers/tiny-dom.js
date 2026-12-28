// A tiny DOM from an editor's HTML, enough for forum-editor/from-dom.js: elements, text, attributes, entities.
export function dom(html) {
  const root = { nodeType: 1, nodeName: "ROOT", childNodes: [], attrs: {} };
  const stack = [root];
  const VOID = new Set(["BR", "IMG", "INPUT"]);
  const decode = (s) =>
    s
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&");
  for (const m of html.matchAll(/<(\/?)([a-z0-9]+)((?:\s+[a-z-]+(?:="[^"]*")?)*)\s*>|([^<]+)/gi)) {
    const top = stack[stack.length - 1];
    if (m[4]) {
      top.childNodes.push({ nodeType: 3, nodeName: "#text", nodeValue: decode(m[4]), childNodes: [] });
      continue;
    }
    const name = m[2].toUpperCase();
    if (m[1]) {
      stack.pop();
      continue;
    }
    const attrs = {};
    for (const a of m[3].matchAll(/([a-z-]+)(?:="([^"]*)")?/gi)) attrs[a[1]] = decode(a[2] ?? "");
    const el = { nodeType: 1, nodeName: name, childNodes: [], attrs, getAttribute: (k) => attrs[k] ?? null };
    top.childNodes.push(el);
    if (!VOID.has(name)) stack.push(el);
  }
  return root;
}
