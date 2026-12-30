import assert from "node:assert/strict";
import test from "node:test";
import { stagePlacement, validRenderScale } from "../src/rendering.ts";

const pet = { offsetX: 120, offsetY: 50, scaleX: 1.25, scaleY: 0.75 };
const input = { ...pet, scale: "noScale", salign: "", renderScale: 0.5 };

test("native scale and invalid ratios preserve the original placement", () => {
  for (const renderScale of [1, NaN, 0, -1, Infinity]) {
    assert.equal(validRenderScale(renderScale), 1);
    assert.deepEqual(stagePlacement({ ...input, renderScale }), pet);
  }
});

test("Flash handles scaling for modes that fit the stage", () => {
  for (const scale of ["showAll", "noBorder", "exactFit"]) {
    assert.deepEqual(stagePlacement({ ...input, scale }), pet);
  }
});

test("noScale preserves coordinates relative to the stage anchor", () => {
  for (const [salign, cx, cy] of [["", 250, 187.5], ["tl", 0, 0], ["BR", 500, 375], ["T", 250, 0]]) {
    for (const renderScale of [1, 0.75, 0.5, 0.25]) {
      const placement = stagePlacement({ ...input, salign, renderScale });
      for (const [x, y] of [[0, 0], [-66, 180], [430, 320]]) {
        assert.equal((placement.offsetX + placement.scaleX * x - cx) / renderScale, pet.offsetX + pet.scaleX * x - cx);
        assert.equal((placement.offsetY + placement.scaleY * y - cy) / renderScale, pet.offsetY + pet.scaleY * y - cy);
      }
    }
  }
});
