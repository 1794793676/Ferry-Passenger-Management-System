import test from "node:test";
import assert from "node:assert/strict";
import { query } from "./api.js";
test("保留零值和中文，忽略空筛选", () =>
  assert.equal(
    query({ page: 0, name: "港", date: "" }),
    "?page=0&name=%E6%B8%AF",
  ));
