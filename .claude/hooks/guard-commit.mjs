// Claude Code hook (PreToolUse, Bash): runs before every shell command Claude wants to run.
// If the command is a git commit:
//   1. it runs the full check (`npm run ci`) and blocks the commit when anything fails;
//   2. if the commit changes docs/user-stories.md, it asks Ceci before letting it through.
// Exit code 2 = block the command and show stderr to Claude. Exit code 0 = let it run.
import { execSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const input = JSON.parse(readFileSync(0, "utf8"));
const command = input.tool_input?.command ?? "";

if (!/\bgit\b[^\n;&|]*\bcommit\b/.test(command)) process.exit(0);

const cwd = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();

const result = spawnSync("npm", ["run", "ci"], { cwd, encoding: "utf8" });
if (result.status !== 0) {
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim().split("\n").slice(-60).join("\n");
  console.error(
    "Commit blocked: `npm run ci` failed. Fix the failures below, then commit again.\n" +
      "If a test and the acceptance criteria disagree, stop and ask Ceci. Do not change the spec to make a test pass.\n\n" +
      output,
  );
  process.exit(2);
}

// Files this commit will include: what is staged, plus tracked changes when using -a / --all.
const git = (args) => execSync(`git ${args}`, { cwd, encoding: "utf8" }).split("\n");
const changed = git("diff --cached --name-only");
if (/\s-[a-zA-Z]*a|\s--all\b/.test(command)) changed.push(...git("diff --name-only"));

if (changed.includes("docs/user-stories.md")) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "ask",
        permissionDecisionReason: "Checks passed, but this commit changes docs/user-stories.md, the source of truth. Only Ceci can approve that.",
      },
    }),
  );
}
process.exit(0);
