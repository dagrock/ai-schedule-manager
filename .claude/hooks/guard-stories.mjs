// Claude Code hook (PreToolUse, Edit/Write): runs before Claude edits a file.
// docs/user-stories.md is the source of truth and belongs to Ceci, so any edit to it
// pauses and asks her first. This is the guard against "rewrite the spec so the test passes".
import { readFileSync } from "node:fs";

const input = JSON.parse(readFileSync(0, "utf8"));
const path = input.tool_input?.file_path ?? input.tool_input?.notebook_path ?? "";

if (path.replaceAll("\\", "/").endsWith("docs/user-stories.md")) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "ask",
        permissionDecisionReason:
          "docs/user-stories.md is the source of truth. Claude must not change it unless Ceci approves this edit.",
      },
    }),
  );
}
process.exit(0);
