import { describe, expect, it } from "vitest";
import {
  fullTechnicalError,
  resolveRunnerUrl,
  sanitizeTechnicalText,
  validateSingleGithubUsername,
} from "@/lib/backend/handlers/shared/sherlock-poc";

describe("Sherlock PoC scope rules", () => {
  it("accepts only the confirmed single public GitHub username shape", () => {
    expect(validateSingleGithubUsername("sherlock-project")).toBe(true);
    expect(validateSingleGithubUsername("octocat")).toBe(true);
  });

  it("rejects bulk input and shell metacharacters", () => {
    expect(validateSingleGithubUsername("one two")).toBe(false);
    expect(validateSingleGithubUsername(["one", "two"])).toBe(false);
    expect(validateSingleGithubUsername("one;whoami")).toBe(false);
    expect(validateSingleGithubUsername("one\nwhoami")).toBe(false);
  });

  it("rejects invalid GitHub username boundaries and excessive length", () => {
    expect(validateSingleGithubUsername("-octocat")).toBe(false);
    expect(validateSingleGithubUsername("octocat-")).toBe(false);
    expect(validateSingleGithubUsername("a".repeat(40))).toBe(false);
    expect(validateSingleGithubUsername("")).toBe(false);
  });

  it("allows the local runner only outside production", () => {
    expect(resolveRunnerUrl(undefined, false)).toBe("http://127.0.0.1:8765");
    expect(resolveRunnerUrl(undefined, true)).toBe("");
    expect(resolveRunnerUrl("http://127.0.0.1:8765", true)).toBe("");
  });

  it("requires an HTTPS origin without embedded credentials in production", () => {
    expect(resolveRunnerUrl("https://runner.example.com", true)).toBe("https://runner.example.com");
    expect(resolveRunnerUrl("http://runner.example.com", true)).toBe("");
    expect(resolveRunnerUrl("https://user:pass@runner.example.com", true)).toBe("");
  });
});

describe("Sherlock PoC secret-safe diagnostics", () => {
  it("redacts bearer tokens and key assignments while preserving the failure", () => {
    const result = sanitizeTechnicalText("HTTP 401 Authorization: Bearer abc123\napikey=xyz789 token: qwe456");
    expect(result).toContain("HTTP 401");
    expect(result).not.toContain("abc123");
    expect(result).not.toContain("xyz789");
    expect(result).not.toContain("qwe456");
    expect(result).toContain("[REDACTED]");
  });

  it("removes terminal controls and URL credentials", () => {
    const result = sanitizeTechnicalText("\u001b[31mfailed\u001b[0m https://user:pass@example.com");
    expect(result).toBe("failed https://[REDACTED]@example.com");
  });

  it("includes exception type, message and stack for correction", () => {
    const result = fullTechnicalError(new Error("runner offline"));
    expect(result).toContain("Error: runner offline");
    expect(result).toContain("at ");
  });
});
