#!/usr/bin/env node
// Keeps merged ADRs immutable: once docs/adr/NNN-*.md is on main, a change
// may only touch its Status, add a "superseded by" note that links to
// another ADR, or add blank lines. New ADRs need an unused number and a row
// in docs/adr/README.md. Fixing a typo, a link or a redaction in a merged
// ADR takes the adr-amend label, which skips the CI job.
//
//   node scripts/check-adr-immutability.mjs [--base <ref>] [--head <ref>]   check the branch diff (CI, manual)
//   node scripts/check-adr-immutability.mjs --hook                          Claude Code PreToolUse hook (JSON on stdin)
//
// The hook asks for confirmation instead of blocking, since an amendment
// can be legitimate; CI is the gate.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ADR_DIR = "docs/adr";
const ADR_FILE = /^docs\/adr\/(\d{3})-[^/]+\.md$/;
const INDEX = `${ADR_DIR}/README.md`;

// A heading ends the Status section; "## Status" starts it.
const HEADING = /^#{1,6}\s/;
const STATUS_HEADING = /^##\s+Status\s*$/i;
const STATUS_LINE = /^\*\*Status:\*\*/;

// An italic paragraph such as
// *Partially superseded by [ADR-023](023-api-contract.md): …*
const SUPERSEDED_NOTE = /^\*(?!\*).*\bsuperseded by \[ADR[- ]?\d+\]\((?:\.\/)?\d{3}-[^)\s]+\.md\).*\*$/i;
const ADR_LINK = /\]\((?:\.\/)?(\d{3}-[^)\s]+\.md)\)/g;

const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();

const isBlank = (line) => line.trim() === "";

// Indexes of the lines that belong to the Status: the body of a "## Status"
// section, or a "**Status:**" line. The heading itself isn't included, so
// adding a second "## Status" heading can't open up the rest of the file.
function statusLines(lines) {
  const status = new Set();
  let inSection = false;
  lines.forEach((line, index) => {
    if (HEADING.test(line)) {
      inSection = STATUS_HEADING.test(line);
      return;
    }
    if (inSection || STATUS_LINE.test(line)) status.add(index);
  });
  return status;
}

// A longest-common-subsequence line diff: the indexes of the lines removed
// from `a` and added in `b`. ADRs are a few hundred lines at most.
function lineDiff(a, b) {
  const n = a.length;
  const m = b.length;
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const removed = [];
  const added = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      removed.push(i++);
    } else {
      added.push(j++);
    }
  }
  while (i < n) removed.push(i++);
  while (j < m) added.push(j++);
  return { removed, added };
}

const quote = (line) => {
  const text = line.trim();
  return `"${text.length > 80 ? `${text.slice(0, 77)}...` : text}"`;
};

// The first ADR that `line` links to and that doesn't exist, or null.
function missingLink(line, adrNames) {
  for (const [, target] of line.matchAll(ADR_LINK)) {
    if (!adrNames.has(target)) return target;
  }
  return null;
}

// What an edit from `before` to `after` changes beyond the Status, superseded
// notes and blank lines. `adrNames` holds the ADR file names a note may link
// to. An empty list means the edit is allowed.
export function adrViolations(before, after, adrNames) {
  const a = before.split("\n");
  const b = after.split("\n");
  const statusBefore = statusLines(a);
  const statusAfter = statusLines(b);
  const { removed, added } = lineDiff(a, b);
  const problems = [];
  for (const index of removed) {
    if (isBlank(a[index]) || statusBefore.has(index)) continue;
    problems.push(`removes or changes line ${index + 1}: ${quote(a[index])}`);
  }
  for (const index of added) {
    const line = b[index];
    if (isBlank(line)) continue;
    const missing = missingLink(line, adrNames);
    if (missing) problems.push(`adds line ${index + 1}, which links to ${missing}, which doesn't exist`);
    else if (!statusAfter.has(index) && !SUPERSEDED_NOTE.test(line.trim())) {
      problems.push(`adds line ${index + 1}, which isn't a Status change or a superseded-by note: ${quote(line)}`);
    }
  }
  return problems;
}

const adrNumber = (file) => ADR_FILE.exec(file)?.[1];

function adrFilesAt(root, ref) {
  return git(root, "ls-tree", "-r", "--name-only", ref, "--", `${ADR_DIR}/`)
    .split("\n")
    .filter((file) => ADR_FILE.test(file));
}

// Problems with the ADRs a branch adds: a number already used on the base
// or by another ADR, or no row in the README index.
export function newAdrProblems(newFiles, headFiles, baseFiles, index) {
  const problems = [];
  for (const file of newFiles) {
    const number = adrNumber(file);
    const name = path.basename(file);
    const taken = baseFiles.filter((other) => adrNumber(other) === number);
    const twins = headFiles.filter((other) => other !== file && adrNumber(other) === number);
    if (taken.length) problems.push(`${file}: ADR ${number} is already taken by ${taken.join(", ")} on the base`);
    else if (twins.length) problems.push(`${file}: ADR ${number} is also used by ${twins.join(", ")}`);
    if (!index.includes(`(${name})`)) problems.push(`${file}: no row in ${INDEX}`);
  }
  return problems;
}

function runDiff(args) {
  const root = git(process.cwd(), "rev-parse", "--show-toplevel");
  const option = (name, fallback) => {
    const index = args.indexOf(name);
    return index === -1 ? fallback : args[index + 1];
  };
  const base = option("--base", "origin/main");
  const head = option("--head", "HEAD");
  // Edits are judged against where the branch started; numbers against the
  // base as it is now, so an ADR merged since then still counts as taken.
  const start = git(root, "merge-base", base, head);

  const startFiles = adrFilesAt(root, start);
  const headFiles = adrFilesAt(root, head);
  const headSet = new Set(headFiles);
  const startSet = new Set(startFiles);
  const headNames = new Set(headFiles.map((file) => path.basename(file)));
  const problems = [];

  for (const file of startFiles) {
    if (!headSet.has(file)) {
      problems.push(`${file}: deleted or renamed`);
      continue;
    }
    const before = git(root, "show", `${start}:${file}`);
    const after = git(root, "show", `${head}:${file}`);
    if (before === after) continue;
    for (const problem of adrViolations(before, after, headNames)) problems.push(`${file}: ${problem}`);
  }

  const newFiles = headFiles.filter((file) => !startSet.has(file));
  const baseFiles = adrFilesAt(root, base).filter((file) => !startSet.has(file));
  const index = headFiles.length ? git(root, "show", `${head}:${INDEX}`) : "";
  problems.push(...newAdrProblems(newFiles, headFiles, baseFiles, index));

  if (problems.length === 0) {
    console.log(`Merged ADRs unchanged beyond Status and superseded notes; ${newFiles.length} new ADR(s).`);
    return 0;
  }
  console.error("ADR check failed:");
  for (const problem of problems) console.error(`  ${problem}`);
  console.error(
    "A merged ADR is a record: replace a decision with a new ADR and mark the old one superseded " +
      `(CONTRIBUTING.md, "ADR rule"). For a typo, link or redaction fix, add the adr-amend label.`,
  );
  return 1;
}

// The file after an Edit, MultiEdit or Write, or null when the edit wouldn't
// apply (the tool will fail on its own).
function contentAfter(toolName, input, current) {
  if (toolName === "Write") return input.content ?? "";
  const edits = toolName === "MultiEdit" ? (input.edits ?? []) : [input];
  let text = current;
  for (const edit of edits) {
    const from = edit.old_string ?? "";
    const to = edit.new_string ?? "";
    if (!text.includes(from)) return null;
    text = edit.replace_all ? text.split(from).join(to) : text.replace(from, () => to);
  }
  return text;
}

// The ref that stands for "merged": origin/main, else main, else HEAD.
function mergedRef(root) {
  for (const ref of ["origin/main", "main"]) {
    try {
      git(root, "rev-parse", "--verify", "--quiet", `${ref}^{commit}`);
      return ref;
    } catch {
      // try the next one
    }
  }
  return "HEAD";
}

function isMerged(root, file) {
  try {
    git(root, "cat-file", "-e", `${mergedRef(root)}:${file}`);
    return true;
  } catch {
    return false;
  }
}

function ask(reason) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "ask",
        permissionDecisionReason: reason,
      },
    }),
  );
  return 0;
}

function runHook() {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const toolInput = input.tool_input ?? {};
  const target = toolInput.file_path;
  if (!target || !["Edit", "MultiEdit", "Write"].includes(input.tool_name)) return 0;

  const cwd = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();
  const root = realpathSync(git(cwd, "rev-parse", "--show-toplevel"));
  const absolute = path.resolve(cwd, target);
  const resolved = existsSync(absolute) ? realpathSync(absolute) : absolute;
  const file = path.relative(root, resolved).split(path.sep).join("/");
  if (!ADR_FILE.test(file) || !isMerged(root, file)) return 0;

  const current = existsSync(resolved) ? readFileSync(resolved, "utf8") : "";
  const after = contentAfter(input.tool_name, toolInput, current);
  if (after === null) return 0;
  const adrNames = new Set(readdirSync(path.join(root, ADR_DIR)).filter((name) => /^\d{3}-.+\.md$/.test(name)));
  const problems = adrViolations(current, after, adrNames);
  if (problems.length === 0) return 0;
  return ask(
    `${file} is a merged ADR, and this edit ${problems[0]}` +
      (problems.length > 1 ? ` (and ${problems.length - 1} more change(s))` : "") +
      ". Merged ADRs change only their Status and superseded-by notes: record a new decision in a new ADR. " +
      "Approve only for a typo, link or redaction fix, which needs the adr-amend label on the PR.",
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.includes("--hook")) {
    let code;
    try {
      code = runHook();
    } catch (error) {
      // Fail towards asking: an error shouldn't wave an ADR edit through.
      code = ask(`The ADR immutability hook failed (${error.message}); check this edit by hand.`);
    }
    process.exit(code);
  }
  process.exit(runDiff(args));
}
