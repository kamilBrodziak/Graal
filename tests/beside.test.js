import { test } from "node:test";
import assert from "node:assert/strict";
import { besideStyle } from "../extension/core/ui/beside.js";

const WIN = { width: 800, height: 500 };
const AREA = { top: 50, bottom: 490 };
const BOX = { width: 400, height: 90 };
const at = (top, left = 20) => besideStyle({ left, top, bottom: top + 20 }, BOX, AREA, WIN);

test("a box beside a line: under it, above it at the bottom, inside the window", () => {
  assert.equal(at(100), "left:20px;top:126px");
  assert.equal(at(450), "left:20px;top:354px", "no room under it");
  assert.equal(at(100, 700), "left:392px;top:126px", "not past the right edge");
  const low = besideStyle({ left: 20, top: 60, bottom: 80 }, BOX, AREA, { width: 800, height: 150 });
  assert.equal(low, "left:20px;top:52px", "room on neither side: inside the window");
});

test("the line scrolled away: the box isn't seen, but keeps its field", () => {
  assert.match(at(10), /opacity:0/);
  assert.match(at(495), /opacity:0/);
});
