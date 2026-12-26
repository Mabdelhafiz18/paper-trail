import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

for (const target of ["DATABASE_URL", "TEST_DATABASE_URL", "PGHOST"]) {
  test("refuses inherited " + target + " before database setup", () => {
    const path = pathToFileURL(resolve("scripts/isolated.mjs"));
    const result = spawnSync(
      process.execPath,
      [path.pathname, "nonexistent.js"],
      { env: { PATH: "/missing", [target]: "invalid" }, encoding: "utf8" },
    );
    assert.match(result.stderr, /Refusing inherited database configuration/);
    assert.notEqual(result.status, 0);
  });
}
