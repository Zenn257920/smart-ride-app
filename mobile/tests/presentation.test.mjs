import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { ApiError, message } from "../src/api.ts";
import {
  dayLabel,
  placeLabel,
  paymentName,
  statusLabel,
  transactionName,
  countLabel,
} from "../src/presentation.ts";

test("display API codes as ride and payment labels", () => {
  assert.equal(paymentName("ewallet"), "Wallet");
  assert.equal(statusLabel("started"), "On the way");
  assert.equal(statusLabel("no_show"), "No-show");
  assert.equal(transactionName("ride_earning"), "Ride earnings");
  assert.equal(transactionName("unrecognized_type"), "Wallet activity");
  assert.equal(statusLabel("internal_code"), "Status unavailable");
  assert.equal(countLabel(1, "seat"), "1 seat");
  assert.equal(countLabel(0, "seat"), "0 seats");
});

test("preserve named stops and avoid exposing GPS numbers as a place name", () => {
  assert.equal(placeLabel("GPS 16.78000, 96.20123"), "Pinned location");
  assert.equal(placeLabel("လှည်းတန်း"), "လှည်းတန်း");
  assert.equal(placeLabel("Terminal 1, Yangon"), "Terminal 1, Yangon");
});

test("day labels cross midnight and year boundaries", () => {
  const now = new Date(2026, 11, 31, 23, 45);
  assert.equal(dayLabel(now, now), "Today");
  assert.equal(dayLabel(new Date(2027, 0, 1, 0, 30), now), "Tomorrow");
  assert.match(dayLabel(new Date(2027, 0, 2), now), /2027/);
});

test("hide error payloads and keep useful validation messages", () => {
  for (const [code, text] of [
    [500, "Database connection refused"],
    [400, "INVALID_SIGN_IN"],
    [400, "<html>Error</html>"],
    [400, '{"field":"password"}'],
    [429, "Too Many Requests"],
    [400, "Request failed (400)"],
  ]) {
    assert.ok(!message(new ApiError(text, code)).includes(text));
  }
  const detail = "Choose a future departure.";
  assert.equal(message(new ApiError(detail, 400)), detail);
});

test("React Native text literals are wrapped in Text", () => {
  const invalid = [];
  for (const name of readdirSync("src", { recursive: true }).filter((file) =>
    file.endsWith(".tsx"),
  )) {
    const file = ts.createSourceFile(
      name,
      readFileSync(join("src", name), "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    function visit(node) {
      if (
        ts.isJsxElement(node) &&
        node.openingElement.tagName.getText(file) !== "Text"
      ) {
        for (const child of node.children) {
          if (
            (ts.isJsxText(child) && child.text.trim()) ||
            (ts.isJsxExpression(child) &&
              child.expression &&
              ts.isStringLiteralLike(child.expression))
          ) {
            invalid.push(
              name +
                " at line " +
                (file.getLineAndCharacterOfPosition(child.getStart(file)).line +
                  1),
            );
          }
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(file);
  }
  assert.deepEqual(invalid, []);
});
