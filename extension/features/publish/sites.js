// @ts-check
// What each publish step does on each site. The panel turns these into commands for the page scripts (page/*.js).
// The selectors are text-based guesses (labels, placeholders, option texts), so each step reports
// what it found and the user checks the result. Nothing here clicks the final Publish button.

import { TAG_LIMITS } from "../../core/text.js";

export const SITES = {
  printables: {
    name: "Printables",
    newUrl: "https://www.printables.com/model/create",
    titleMax: 0,
    photoMax: 0,
    tagSpaces: "_",
  },
  makerworld: {
    name: "MakerWorld",
    newUrl: "https://makerworld.com/en/my/models/publish",
    titleMax: 50,
    photoMax: 16,
    tagSpaces: " ",
  },
  // phpBB reply form in the user's topic (t= is the topic, the same for every post); BBCode, no files
  forum: {
    name: "Forum",
    newUrl: "https://www.gry-planszowe.pl/posting.php?mode=reply&t=78713",
    titleMax: 124,
    photoMax: 0,
    format: "bbcode",
  },
};

// Category (pickPath in page/choose.js).
// Printables: "Main category (required)" is a custom select (a button opening a list); Board Games sits
// in a sub-category under Toys & Games, picked in the "Subcategory" field that appears next.
const BOARD_GAMES = String.raw`^board\s*games?$`;
const CATEGORY_PRINTABLES = {
  label: "Category",
  levels: [
    {
      name: "Main category",
      question: String.raw`^\W*(main\s+)?categor(y|ies)\b`,
      answer: String.raw`^(toys\s*(&|and)\s*games|games|board\s*games?)$`,
    },
    { name: "Subcategory", question: String.raw`^\W*sub.?categor`, answer: BOARD_GAMES },
  ],
  final: BOARD_GAMES,
};
// MakerWorld: "Category" with a quick-search box (MUI autocomplete): type, then pick the result.
const CATEGORY_MAKERWORLD = {
  label: "Category",
  levels: [{ name: "Category", question: String.raw`^\W*categor(y|ies)\b`, answer: BOARD_GAMES }],
  search: "Board games",
  final: BOARD_GAMES,
};

const LICENSE_PRINTABLES = "attribution.{0,6}non-?commercial.{0,6}share.?alike";

/** Steps grouped by page ("screen") of the site's upload flow. */
export function stepsFor(site, job) {
  const f = job.files || {};
  const cover = (f.photos || []).slice(0, 1);
  if (site === "forum") {
    return [
      {
        screen: "Reply form",
        steps: [
          {
            id: "subject",
            label: "Title (Tytuł)",
            cmds: [
              {
                cmd: "fillField",
                args: { selector: "#subject, input[name=subject]", value: job.title, label: "Tytuł" },
              },
            ],
          },
          {
            id: "message",
            label: "Message (BBCode)",
            cmds: [
              {
                cmd: "fillField",
                args: { selector: "#message, textarea[name=message]", value: job.bbcode, label: "Message" },
              },
            ],
          },
        ],
      },
    ];
  }
  if (site === "printables") {
    return [
      {
        screen: "Model page",
        steps: [
          {
            id: "files",
            label: `Model files (${(f.stl || []).length} STL + ${(f.threeMf || []).length} 3MF)`,
            cmds: [
              {
                cmd: "attach",
                args: { files: [...(f.stl || []), ...(f.threeMf || [])], kind: "model", label: "model files" },
              },
            ],
          },
          {
            id: "photos",
            label: `Photos (${(f.photos || []).length})`,
            cmds: [{ cmd: "attach", args: { files: f.photos || [], kind: "image", label: "photos", oneByOne: true } }],
          },
          {
            id: "text",
            label: "Name, summary, description",
            cmds: [
              {
                cmd: "fillText",
                args: { words: ["name", "title"], value: job.title, avoid: ["search", "tag", "summary"] },
              },
              ...(job.summary ? [{ cmd: "fillText", args: { words: ["summary"], value: job.summary } }] : []),
              { cmd: "fillRich", args: { html: job.html, text: job.text } },
            ],
          },
          {
            id: "tags",
            label: `Tags (${job.tags.length})`,
            cmds: [{ cmd: "addTags", args: { tags: job.tags, words: ["tag"] } }],
          },
          { id: "category", label: "Category: Board Games", cmds: [{ cmd: "pickPath", args: CATEGORY_PRINTABLES }] },
          {
            id: "origin",
            label: "Model origin: Original model",
            cmds: [
              {
                cmd: "choose",
                args: {
                  question: String.raw`model origin|this is a\b`,
                  answer: String.raw`^original model`,
                  label: "Model origin",
                },
              },
            ],
          },
          {
            id: "license",
            label: "License: CC BY-NC-SA",
            cmds: [
              {
                cmd: "pickPath",
                args: {
                  label: "License",
                  levels: [{ name: "License", question: "^licen[cs]e", answer: LICENSE_PRINTABLES }],
                },
              },
            ],
          },
          {
            id: "ai",
            label: "AI generated: No",
            cmds: [
              { cmd: "choose", args: { question: "\\bAI\\b|artificial intelligence", answer: "^no\\b", label: "AI" } },
            ],
          },
        ],
      },
    ];
  }
  return [
    {
      screen: "Step 1 – files",
      steps: [
        {
          id: "3mfYes",
          label: "Publish 3MF: Yes",
          cmds: [{ cmd: "choose", args: { question: "3mf|print profile", answer: "^yes", label: "3MF" } }],
        },
        // the 3MF field may only show up after "Yes", so it waits for that step
        {
          id: "3mf",
          after: ["3mfYes"],
          label: `3MF (${(f.threeMf || []).length})`,
          cmds: [{ cmd: "attach", args: { files: f.threeMf || [], kind: "model", prefer: "3mf", label: "3MF files" } }],
        },
        {
          id: "stl",
          label: `STL files (${(f.stl || []).length})`,
          cmds: [{ cmd: "attach", args: { files: f.stl || [], kind: "model", prefer: "stl", label: "STL files" } }],
        },
      ],
    },
    {
      screen: "Step 2 – details",
      steps: [
        // three picture fields: two single covers (the model's cover photo) and the photo list.
        // Each cover opens a crop popup that takes over the page, so the covers run first in the form
        // lane, one at a time, each waiting until the popup is confirmed; the typing steps come after.
        // The photo list uploads in the upload lane meanwhile.
        {
          id: "cover43",
          lane: "form",
          label: "Web/App cover 4:3 (cover photo, confirm the crop popup)",
          cmds: [
            {
              cmd: "attach",
              args: { files: cover, kind: "image", near: String.raw`4\s*:\s*3`, label: "4:3 cover", waitDialog: true },
            },
          ],
        },
        {
          id: "cover34",
          lane: "form",
          label: "App cover 3:4 (cover photo, confirm the crop popup)",
          cmds: [
            {
              cmd: "attach",
              args: { files: cover, kind: "image", near: String.raw`3\s*:\s*4`, label: "3:4 cover", waitDialog: true },
            },
          ],
        },
        {
          id: "photos",
          label: `Real life photos (${(f.photos || []).length})`,
          cmds: [
            {
              cmd: "attach",
              args: { files: f.photos || [], kind: "image", near: String.raw`real.?life|photos\s*\(`, label: "photos" },
            },
          ],
        }, // MakerWorld keeps the order of one multi-file upload
        {
          id: "text",
          label: "Title & description",
          cmds: [
            { cmd: "fillText", args: { words: ["title", "name"], value: job.title, avoid: ["search", "tag"] } },
            { cmd: "fillRich", args: { html: job.html, text: job.text } },
          ],
        },
        {
          id: "tags",
          label: `Tags (${job.tags.length})`,
          cmds: [{ cmd: "addTags", args: { tags: job.tags, words: ["tag"], max: TAG_LIMITS.makerworld } }],
        },
        { id: "category", label: "Category: Board Games", cmds: [{ cmd: "pickPath", args: CATEGORY_MAKERWORLD }] },
        {
          id: "license",
          label: "License: share alike, non-commercial",
          cmds: [
            { cmd: "choose", args: { question: "adaptations", answer: "same way|share.?alike", label: "Adaptations" } },
            { cmd: "choose", args: { question: "commercial use", answer: "^no\\b", label: "Commercial use" } },
          ],
        },
        {
          id: "visibility",
          label: "Visibility: Public",
          cmds: [{ cmd: "choose", args: { question: "visib", answer: "^public$", label: "Visibility" } }],
        },
      ],
    },
  ];
}
