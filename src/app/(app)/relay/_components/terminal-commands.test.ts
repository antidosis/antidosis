import { describe, expect, it } from "vitest";

import { COMMANDS, generateHelpText, resolveCommand } from "./terminal-commands";

describe("COMMANDS", () => {
  it("has unique command names", () => {
    const names = COMMANDS.map((c) => c.name);
    const unique = new Set(names);
    expect(unique.size).toBe(names.length);
  });

  it("has no duplicate aliases across commands", () => {
    const aliasMap = new Map<string, string[]>();
    for (const cmd of COMMANDS) {
      for (const alias of cmd.aliases) {
        const key = alias.toLowerCase();
        if (!aliasMap.has(key)) aliasMap.set(key, []);
        aliasMap.get(key)!.push(cmd.name);
      }
    }
    const duplicates = Array.from(aliasMap.entries()).filter(([, cmds]) => cmds.length > 1);
    expect(duplicates).toEqual([]);
  });

  it("no alias shadows another command's name", () => {
    const names = new Set(COMMANDS.map((c) => c.name.toLowerCase()));
    for (const cmd of COMMANDS) {
      for (const alias of cmd.aliases) {
        expect(
          names.has(alias.toLowerCase()),
          `alias "${alias}" of /${cmd.name} shadows a command name`
        ).toBe(false);
      }
    }
  });

  it("every usage string's primary form resolves through resolveCommand", () => {
    for (const cmd of COMMANDS) {
      const primary = cmd.usage.split(" or ")[0].trim();
      expect(primary.startsWith("/"), `usage for /${cmd.name} must start with /`).toBe(true);
      const token = primary.slice(1).split(" ")[0].toLowerCase();
      const resolved = resolveCommand(token);
      expect(resolved?.name, `primary form "${primary}" of /${cmd.name} must resolve`).toBe(
        cmd.name
      );
    }
  });

  it("every command has required fields", () => {
    for (const cmd of COMMANDS) {
      expect(cmd.name).toBeTruthy();
      expect(cmd.description).toBeTruthy();
      expect(cmd.usage).toBeTruthy();
      expect(cmd.category).toBeTruthy();
      expect(typeof cmd.adminOnly).toBe("boolean");
      expect(typeof cmd.implemented).toBe("boolean");
    }
  });

  it("help command exists and is implemented", () => {
    const help = COMMANDS.find((c) => c.name === "help");
    expect(help).toBeDefined();
    expect(help!.implemented).toBe(true);
    expect(help!.aliases).toContain("h");
  });

  it("dm command exists and is implemented", () => {
    const dm = COMMANDS.find((c) => c.name === "dm");
    expect(dm).toBeDefined();
    expect(dm!.implemented).toBe(true);
  });

  it("can find command by alias", () => {
    const byAlias = COMMANDS.find((c) => c.aliases.map((a) => a.toLowerCase()).includes("h"));
    expect(byAlias?.name).toBe("help");
  });

  it("categories are valid", () => {
    const validCategories = new Set([
      "chat",
      "profile",
      "needs",
      "contracts",
      "reviews",
      "notifications",
      "social",
      "discovery",
      "lab",
      "misc",
      "admin",
      "editing",
      "credentials",
      "shell",
    ]);
    for (const cmd of COMMANDS) {
      expect(validCategories.has(cmd.category)).toBe(true);
    }
  });
});

describe("generateHelpText", () => {
  it("advanced help includes the chat category with /dm and /me", () => {
    const text = generateHelpText(false, "tester", true);
    expect(text).toContain("Chat:");
    expect(text).toContain("/dm");
    expect(text).toContain("/me");
  });

  it("tells non-admins that admin help is moderator-only", () => {
    const text = generateHelpText(false, "tester", false, "admin");
    expect(text).toContain("moderators");
  });

  it("shows admins the admin command section", () => {
    const text = generateHelpText(true, "tester", false, "admin");
    expect(text).toContain("/admin-stats");
  });
});
