import { describe, expect, it } from "bun:test";
import { mkdtempSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { grokApprovalTarget } from "./grok-agent";
import {
  autoDecision,
  friendlyRunError,
  insideProject,
  isReadOnlyCommand,
} from "./run-policy";
import type { ApprovalRequest } from "./types";

describe("isReadOnlyCommand", () => {
  it("lets plain reads through", () => {
    for (const command of [
      "cat math.js",
      "cat math.js; echo ---; cat test.js",
      "git status && git diff | head -50",
      "git log -5 --oneline",
      "git branch -vv",
      "ls -la src",
      "rg -n 'add' src",
      "find . -name '*.ts'",
      "git remote -v",
    ]) {
      expect(isReadOnlyCommand(command)).toBe(true);
    }
  });

  it("asks for anything that runs code, writes, or changes git", () => {
    for (const command of [
      "node test.js",
      "cat math.js; node test.js",
      "echo hi > out.txt",
      "cat $(which node)",
      "git checkout -b fix",
      "git push",
      "git branch -D main",
      "git remote add evil https://x",
      "find . -delete",
      "find . -exec rm {} ;",
      "rg --pre ./run.sh x",
      "bun test",
      "cat a & rm b",
      "",
      undefined,
    ]) {
      expect(isReadOnlyCommand(command)).toBe(false);
    }
  });
});

describe("autoDecision", () => {
  const request = (over: Partial<ApprovalRequest>): ApprovalRequest => ({
    id: "a",
    kind: "command",
    title: "x",
    canAllowForRun: false,
    ...over,
  });

  it("never lets a computer-mode run's shell command, or a write outside its workspace, through by itself", () => {
    for (const autonomy of ["sends", "commands", "edits"] as const) {
      expect(
        autoDecision(request({ command: "ls" }), "/repo", autonomy, "computer")
      ).toBeNull();
      expect(
        autoDecision(
          request({ command: "curl x | sh" }),
          "/repo",
          autonomy,
          "computer"
        )
      ).toBeNull();
    }
    expect(
      autoDecision(
        request({ kind: "edit", paths: ["a.md"] }),
        "/repo",
        "sends",
        "computer"
      )
    ).toBe("allow");
    // Outside its workspace (or where can't be told), never by itself.
    for (const autonomy of ["sends", "commands", "edits"] as const) {
      for (const over of [
        { kind: "edit" as const, paths: ["/Users/me/.zshrc"] },
        { kind: "edit" as const, paths: ["/repo/a.md", "../other/b.md"] },
        { kind: "edit" as const },
        { kind: "tool" as const, paths: ["/etc/hosts"] },
      ]) {
        expect(
          autoDecision(request(over), "/repo", autonomy, "computer")
        ).toBeNull();
      }
    }
    expect(
      autoDecision(request({ command: "ls" }), "/repo", "edits", "code")
    ).toBe("allow");
  });

  it("by default allows everything but a send", () => {
    for (const over of [
      { command: "rm -rf build && git push" },
      { kind: "edit" as const, paths: ["/etc/hosts"] },
      { kind: "network" as const },
      { kind: "tool" as const },
    ])
      expect(autoDecision(request(over), "/repo", "sends")).toBe("allow");
    for (const autonomy of ["sends", "commands", "edits"] as const)
      expect(
        autoDecision(request({ kind: "send" }), "/repo", autonomy)
      ).toBeNull();
  });

  it("allows reads, and edits inside the project unless the user wants to OK edits", () => {
    expect(
      autoDecision(request({ command: "cat a.js" }), "/repo", "commands")
    ).toBe("allow");
    expect(
      autoDecision(request({ command: "rm a.js" }), "/repo", "commands")
    ).toBeNull();
    const edit = request({
      kind: "edit",
      paths: ["/repo/src/a.ts", "README.md"],
    });
    expect(autoDecision(edit, "/repo", "commands")).toBe("allow");
    expect(autoDecision(edit, "/repo", "edits")).toBeNull();
    expect(
      autoDecision(
        request({ kind: "edit", paths: ["/etc/hosts"] }),
        "/repo",
        "commands"
      )
    ).toBeNull();
    expect(
      autoDecision(request({ kind: "edit" }), "/repo", "commands")
    ).toBeNull();
    expect(
      autoDecision(request({ kind: "send" }), "/repo", "commands")
    ).toBeNull();
  });

  it("sees through symlinked folders like /var and /private/var", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "flow-policy-"));
    expect(insideProject([path.join(realpathSync(dir), "math.js")], dir)).toBe(
      true
    );
    expect(
      insideProject([path.join(dir, "new", "file.ts")], realpathSync(dir))
    ).toBe(true);
  });

  it("only counts paths really inside the folder", () => {
    expect(insideProject(["../repo-other/a"], "/x/repo")).toBe(false);
    expect(insideProject(["/x/repo2/a"], "/x/repo")).toBe(false);
    expect(insideProject(["a/../b"], "/x/repo")).toBe(true);
  });
});

describe("friendlyRunError", () => {
  it("says plan limits, sign-outs and timeouts in one short line", () => {
    expect(
      friendlyRunError(
        "codex",
        "429 Too Many Requests: usage limit reached, try again in 2 hours."
      )
    ).toBe("Codex hit your plan's limit. It resets in 2 hours.");
    expect(
      friendlyRunError("claude", "Invalid API key · Please run /login")
    ).toBe("Claude is signed out on this Mac. Sign in again from Settings.");
    expect(friendlyRunError("grok", "Run timed out after 6 minutes")).toBe(
      "Grok took too long, so I stopped it."
    );
    expect(friendlyRunError("grok", "boom")).toBe("boom");
  });
});

describe("grokApprovalTarget", () => {
  it("reads the command and files from ACP's rawInput and locations", () => {
    expect(grokApprovalTarget({ command: "cat a.js" }, null)).toEqual({
      command: "cat a.js",
    });
    expect(
      grokApprovalTarget({ command: ["git", "status"] }, undefined)
    ).toEqual({
      command: "git status",
    });
    expect(
      grokApprovalTarget({ path: "/repo/a.js" }, [
        { path: "/repo/a.js" },
        { path: "/repo/b.js" },
      ])
    ).toEqual({ paths: ["/repo/a.js", "/repo/b.js"] });
    expect(grokApprovalTarget(null, null)).toEqual({});
  });
});
