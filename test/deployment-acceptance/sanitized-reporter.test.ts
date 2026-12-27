import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FullResult, Suite, TestCase, TestResult } from "@playwright/test/reporter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SanitizedReporter from "./sanitized-reporter.js";

const testCase = {
  title: "[AC-P0-001] private test detail",
  parent: { project: () => ({ name: "chromium-390" }) }
} as TestCase;
const result = {
  status: "passed",
  duration: 12,
  retry: 0,
  errors: [{ message: "private failure detail" }]
} as TestResult;
const summary = { status: "passed" } as FullResult;

describe("acceptance reporter", () => {
  let directory: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "sv-report-"));
    vi.stubEnv("ACCEPTANCE_REPORT_DIR", directory);
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(directory, { recursive: true, force: true });
  });
  it("only exports stable case IDs and statuses to the coordinator", async () => {
    const reporter = new SanitizedReporter();
    reporter.onBegin({}, { allTests: () => [testCase] } as Suite);
    reporter.onTestEnd(testCase, result);
    expect(await reporter.onEnd(summary)).toEqual({ status: "passed" });
    expect(JSON.parse(await readFile(join(directory, "cases.json"), "utf8"))).toEqual([
      { id: "chromium-390/AC-P0-001", status: "passed" }
    ]);
    for (const file of await readdir(directory)) {
      expect(await readFile(join(directory, file), "utf8")).not.toContain("private");
    }
  });
  it.each(["skipped", "timedOut", "interrupted", "failed"] as const)(
    "rejects %s even with successful runner status",
    async (status) => {
      const reporter = new SanitizedReporter();
      reporter.onBegin({}, { allTests: () => [testCase] } as Suite);
      reporter.onTestEnd(testCase, { ...result, status });
      expect(await reporter.onEnd(summary)).toEqual({ status: "failed" });
      expect(await readFile(join(directory, "junit.xml"), "utf8")).toContain("<failure");
    }
  );
  it.each(["missing", "duplicate", "retried"])("rejects %s cases", async (mode) => {
    const reporter = new SanitizedReporter();
    reporter.onBegin({}, {
      allTests: () => (mode === "duplicate" ? [testCase, testCase] : [testCase])
    } as Suite);
    if (mode !== "missing")
      reporter.onTestEnd(testCase, { ...result, retry: mode === "retried" ? 1 : 0 });
    expect(await reporter.onEnd(summary)).toEqual({ status: "failed" });
  });
});
