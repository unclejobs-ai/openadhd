// The skill validator accepts exactly the shipped skill set and rejects the old one.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VALIDATOR = path.join(REPO, "scripts", "validate-skills.mjs");
const run = (root) => spawnSync(process.execPath, [VALIDATOR, root], { encoding: "utf8" });

// A scratch tree holding a copy of the shipped skills and agents.
function scratch() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "oa-validate-"));
  for (const dir of ["skills", "agents"]) fs.cpSync(path.join(REPO, dir), path.join(d, dir), { recursive: true });
  return d;
}
const skill = (name) => `---\nname: ${name}\ndescription: x\nlicense: MIT\n---\n# ${name}\n`;

test("the shipped tree passes", () => {
  const r = run(REPO);
  assert.equal(r.status, 0, r.stderr);
});

test("a copy of the shipped tree passes", () => {
  const d = scratch();
  try {
    assert.equal(run(d).status, 0);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test("the old skill names are rejected", () => {
  const d = scratch();
  try {
    for (const old of ["trace", "triage"]) {
      fs.mkdirSync(path.join(d, "skills", old));
      fs.writeFileSync(path.join(d, "skills", old, "SKILL.md"), skill(old));
    }
    const r = run(d);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /skills\/trace: not in the expected skill set/);
    assert.match(r.stderr, /skills\/triage: not in the expected skill set/);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test("a missing skill is rejected", () => {
  const d = scratch();
  try {
    fs.rmSync(path.join(d, "skills", "focus"), { recursive: true });
    const r = run(d);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /skills\/focus: expected skill is missing/);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});
