import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { adrViolations, newAdrProblems } from "./check-adr-immutability.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(here, "check-adr-immutability.mjs");

const headingAdr = `# ADR-001: Authentication

## Status
Accepted

## Date
2026-03-29

## Decision

Email/password for MVP.

## Rationale

- Familiar to every Vendor
`;

const boldAdr = `# ADR 019: Receipt OCR

**Status:** Accepted
**Date:** 2026-05-06

## Decision

Use AnalyzeExpense.
`;

const names = new Set(["001-auth.md", "019-ocr.md", "027-magic-link.md"]);
const check = (before, after) => adrViolations(before, after, names);

describe("adrViolations: allowed edits", () => {
  test("no change", () => {
    assert.deepEqual(check(headingAdr, headingAdr), []);
  });

  test("changes the ## Status section", () => {
    const after = headingAdr.replace("Accepted\n", "Superseded by [ADR-027](027-magic-link.md)\n");
    assert.deepEqual(check(headingAdr, after), []);
  });

  test("adds lines to the ## Status section", () => {
    const after = headingAdr.replace("Accepted\n", "Accepted, partially superseded\n\nSee the index.\n");
    assert.deepEqual(check(headingAdr, after), []);
  });

  test("changes the **Status:** line", () => {
    const after = boldAdr.replace("**Status:** Accepted", "**Status:** Superseded (feature removed)");
    assert.deepEqual(check(boldAdr, after), []);
  });

  test("adds a superseded-by note under the Status", () => {
    const after = headingAdr.replace(
      "## Date",
      "*Partially superseded by [ADR-027](027-magic-link.md): magic link is deferred.*\n\n## Date",
    );
    assert.deepEqual(check(headingAdr, after), []);
  });

  test("adds a superseded-by note further down", () => {
    const after = headingAdr.replace(
      "Email/password for MVP.\n",
      "Email/password for MVP.\n\n*Superseded by [ADR-027](./027-magic-link.md).*\n",
    );
    assert.deepEqual(check(headingAdr, after), []);
  });

  test("adds a note that names what was superseded", () => {
    const after = headingAdr.replace(
      "## Decision",
      "*Implementation approach superseded by [ADR-027](027-magic-link.md). The decision itself stands.*\n\n## Decision",
    );
    assert.deepEqual(check(headingAdr, after), []);
  });

  test("adds blank lines", () => {
    assert.deepEqual(check(headingAdr, headingAdr.replace("## Rationale", "\n\n## Rationale")), []);
  });
});

describe("adrViolations: rejected edits", () => {
  test("rewrites the Decision", () => {
    const problems = check(headingAdr, headingAdr.replace("Email/password for MVP.", "Magic link for MVP."));
    assert.equal(problems.length, 2);
    assert.match(problems[0], /removes or changes line 11: "Email\/password for MVP\."/);
    assert.match(problems[1], /adds line 11, which isn't a Status change/);
  });

  test("removes a Rationale bullet", () => {
    assert.match(check(headingAdr, headingAdr.replace("- Familiar to every Vendor\n", ""))[0], /removes/);
  });

  test("adds a Consequences section", () => {
    assert.ok(check(headingAdr, `${headingAdr}\n## Consequences\n\n- More flows\n`).length > 0);
  });

  test("changes the Date", () => {
    assert.ok(check(headingAdr, headingAdr.replace("2026-03-29", "2026-05-01")).length > 0);
  });

  test("changes the **Date:** line next to **Status:**", () => {
    assert.ok(check(boldAdr, boldAdr.replace("2026-05-06", "2026-05-07")).length > 0);
  });

  test("adds an update block", () => {
    const after = boldAdr.replace("## Decision", "> **Update (2026-10-01):** fallback is off.\n\n## Decision");
    assert.match(check(boldAdr, after)[0], /isn't a Status change/);
  });

  test("adds a note without a link to an ADR", () => {
    const after = headingAdr.replace("## Rationale", "*Superseded by the new auth work.*\n\n## Rationale");
    assert.ok(check(headingAdr, after).length > 0);
  });

  test("adds a note that links to an ADR that doesn't exist", () => {
    const after = headingAdr.replace("## Rationale", "*Superseded by [ADR-099](099-nothing.md).*\n\n## Rationale");
    assert.match(check(headingAdr, after)[0], /099-nothing\.md, which doesn't exist/);
  });

  test("links to an ADR that doesn't exist from the Status section", () => {
    const after = headingAdr.replace("Accepted\n", "Superseded by [ADR-099](099-nothing.md)\n");
    assert.match(check(headingAdr, after)[0], /099-nothing\.md, which doesn't exist/);
  });

  test("renames a section heading to Status to unlock it", () => {
    const after = headingAdr.replace("## Decision", "## Status");
    assert.ok(check(headingAdr, after).length > 0);
  });

  test("rewrites text inside a superseded note", () => {
    const withNote = headingAdr.replace("## Rationale", "*Superseded by [ADR-027](027-magic-link.md): old.*\n\n## Rationale");
    const after = withNote.replace(": old.", ": new.");
    assert.match(check(withNote, after)[0], /removes or changes/);
  });
});

describe("newAdrProblems", () => {
  const index = "| [027](027-magic-link.md) | Magic Link Deferred | Accepted |";

  test("passes a new ADR with an unused number and an index row", () => {
    assert.deepEqual(
      newAdrProblems(["docs/adr/027-magic-link.md"], ["docs/adr/001-auth.md", "docs/adr/027-magic-link.md"], [], index),
      [],
    );
  });

  test("allows a gap in the numbering", () => {
    const gap = "| [029](029-later.md) | Later | Accepted |";
    assert.deepEqual(newAdrProblems(["docs/adr/029-later.md"], ["docs/adr/001-auth.md", "docs/adr/029-later.md"], [], gap), []);
  });

  test("rejects a number taken on the base since the branch started", () => {
    const problems = newAdrProblems(
      ["docs/adr/027-magic-link.md"],
      ["docs/adr/027-magic-link.md"],
      ["docs/adr/027-other.md"],
      index,
    );
    assert.match(problems[0], /ADR 027 is already taken by docs\/adr\/027-other\.md/);
  });

  test("rejects two new ADRs with the same number", () => {
    const both = `${index}\n| [027](027-other.md) | Other | Accepted |`;
    const files = ["docs/adr/027-magic-link.md", "docs/adr/027-other.md"];
    const problems = newAdrProblems(files, files, [], both);
    assert.equal(problems.length, 2);
    assert.match(problems[0], /also used by docs\/adr\/027-other\.md/);
  });

  test("rejects a new ADR missing from the index", () => {
    assert.match(newAdrProblems(["docs/adr/027-magic-link.md"], ["docs/adr/027-magic-link.md"], [], "")[0], /no row/);
  });
});

describe("diff and hook modes in a scratch repository", () => {
  let repo;
  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" });
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    writeFileSync(path.join(repo, file), text);
  };
  const diff = (...args) => spawnSync("node", [script, "--base", "main", ...args], { cwd: repo, encoding: "utf8" });
  const hook = (input) =>
    spawnSync("node", [script, "--hook"], {
      cwd: repo,
      encoding: "utf8",
      input: JSON.stringify(input),
      env: { ...process.env, CLAUDE_PROJECT_DIR: repo },
    });
  const decision = (result) => (result.stdout ? JSON.parse(result.stdout).hookSpecificOutput.permissionDecision : null);
  const adr = "docs/adr/001-auth.md";
  const baseIndex = "| [001](001-auth.md) | Authentication | Accepted |\n";

  before(() => {
    repo = mkdtempSync(path.join(tmpdir(), "adr-guard-"));
    git("init", "-q", "-b", "main");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "test");
    write(adr, headingAdr);
    write("docs/adr/README.md", baseIndex);
    git("add", "-A");
    git("commit", "-q", "-m", "base");
    git("switch", "-q", "-c", "chore/test");
  });
  after(() => rmSync(repo, { recursive: true, force: true }));

  const reset = () => {
    git("switch", "-q", "chore/test");
    git("reset", "-q", "--hard", "main");
  };

  test("passes a new ADR that supersedes part of a merged one", () => {
    reset();
    write("docs/adr/027-magic-link.md", "# ADR-027: Magic Link Deferred\n");
    write("docs/adr/README.md", `${baseIndex}| [027](027-magic-link.md) | Magic Link Deferred | Accepted |\n`);
    write(adr, headingAdr.replace("## Date", "*Partially superseded by [ADR-027](027-magic-link.md).*\n\n## Date"));
    git("add", "-A");
    git("commit", "-qm", "supersede");
    const result = diff();
    assert.equal(result.status, 0, result.stderr);
  });

  test("fails a rewritten Decision", () => {
    reset();
    write(adr, headingAdr.replace("Email/password for MVP.", "Magic link for MVP."));
    git("commit", "-qam", "rewrite");
    const result = diff();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /001-auth\.md: removes or changes line 11/);
    assert.match(result.stderr, /adr-amend/);
  });

  test("fails a deleted ADR", () => {
    reset();
    git("rm", "-q", adr);
    git("commit", "-qm", "delete");
    const result = diff();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /001-auth\.md: deleted or renamed/);
  });

  test("fails a renamed ADR", () => {
    reset();
    git("mv", adr, "docs/adr/001-authentication.md");
    write("docs/adr/README.md", "| [001](001-authentication.md) | Authentication | Accepted |\n");
    git("commit", "-qam", "rename");
    const result = diff();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /001-auth\.md: deleted or renamed/);
  });

  test("fails a number that main took after the branch started", () => {
    reset();
    write("docs/adr/027-magic-link.md", "# ADR-027\n");
    write("docs/adr/README.md", `${baseIndex}| [027](027-magic-link.md) |\n`);
    git("add", "-A");
    git("commit", "-qm", "new adr");
    git("switch", "-q", "main");
    write("docs/adr/027-other.md", "# ADR-027: Other\n");
    git("add", "-A");
    git("commit", "-qm", "other adr");
    git("switch", "-q", "chore/test");
    const result = diff();
    git("switch", "-q", "main");
    git("reset", "-q", "--hard", "HEAD~1");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /ADR 027 is already taken by docs\/adr\/027-other\.md/);
  });

  test("judges --head instead of the checkout", () => {
    reset();
    write(adr, headingAdr.replace("Email/password", "Passkeys"));
    git("commit", "-qam", "rewrite");
    git("switch", "-q", "main");
    const result = diff("--head", "chore/test");
    assert.equal(result.status, 1);
  });

  test("hook asks before a Decision edit to a merged ADR", () => {
    reset();
    const result = hook({
      tool_name: "Edit",
      tool_input: { file_path: path.join(repo, adr), old_string: "Email/password for MVP.", new_string: "Magic link." },
    });
    assert.equal(result.status, 0);
    assert.equal(decision(result), "ask");
  });

  test("hook asks before a Write that rewrites a merged ADR", () => {
    reset();
    const result = hook({ tool_name: "Write", tool_input: { file_path: path.join(repo, adr), content: "# Gone\n" } });
    assert.equal(decision(result), "ask");
  });

  test("hook allows a Status edit to a merged ADR", () => {
    reset();
    const result = hook({
      tool_name: "Edit",
      tool_input: { file_path: path.join(repo, adr), old_string: "Accepted\n", new_string: "Superseded\n" },
    });
    assert.equal(result.status, 0);
    assert.equal(decision(result), null);
  });

  test("hook allows edits to an ADR that isn't merged yet", () => {
    reset();
    write("docs/adr/027-magic-link.md", "# ADR-027\n");
    const result = hook({
      tool_name: "Write",
      tool_input: { file_path: path.join(repo, "docs/adr/027-magic-link.md"), content: "# ADR-027: Rewritten\n" },
    });
    rmSync(path.join(repo, "docs/adr/027-magic-link.md"));
    assert.equal(decision(result), null);
  });

  test("hook ignores files outside docs/adr", () => {
    reset();
    const result = hook({ tool_name: "Write", tool_input: { file_path: path.join(repo, "README.md"), content: "x" } });
    assert.equal(decision(result), null);
  });
});
