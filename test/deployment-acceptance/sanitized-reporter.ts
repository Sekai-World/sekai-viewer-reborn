import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { FullResult, Reporter, Suite, TestCase, TestResult } from "@playwright/test/reporter";

type SafeStatus = "passed" | "failed" | "skipped" | "timedOut" | "interrupted" | "notRun";
type SafeResult = {
  readonly id: string;
  readonly project: string;
  status: SafeStatus;
  durationMs: number;
};

const reportDirectory = (): string =>
  resolve(process.env.ACCEPTANCE_REPORT_DIR ?? "./acceptance-report");
const xml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const html = (value: string): string =>
  xml(value).replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const stableId = (test: TestCase): string =>
  /^\[(AC-P0-\d{3})\]/u.exec(test.title)?.[1] ?? "AC-UNASSIGNED";
const projectName = (test: TestCase): string => test.parent.project()?.name ?? "unassigned-project";
const reportKey = (id: string, project: string): string => `${id}@${project}`;

const normalizeStatus = (status: TestResult["status"]): SafeStatus => {
  switch (status) {
    case "passed":
    case "failed":
    case "skipped":
    case "timedOut":
    case "interrupted":
      return status;
  }
};

/** Publishes stable IDs and outcomes only; never serializes errors, URLs or attachments. */
export default class SanitizedReporter implements Reporter {
  readonly #results = new Map<string, SafeResult>();
  #unassigned = false;

  onBegin(_config: unknown, suite: Suite): void {
    for (const test of suite.allTests()) {
      const id = stableId(test);
      const project = projectName(test);
      if (id === "AC-UNASSIGNED" || this.#results.has(reportKey(id, project)))
        this.#unassigned = true;
      this.#results.set(reportKey(id, project), { id, project, status: "notRun", durationMs: 0 });
    }
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const id = stableId(test);
    const project = projectName(test);
    const key = reportKey(id, project);
    const existing = this.#results.get(key);
    if (!existing || existing.status !== "notRun" || result.retry !== 0 || id === "AC-UNASSIGNED")
      this.#unassigned = true;
    this.#results.set(key, {
      id,
      project,
      status: normalizeStatus(result.status),
      durationMs: result.duration
    });
  }

  async onEnd(result: FullResult): Promise<{ status: FullResult["status"] }> {
    const tests = [...this.#results.values()];
    const passed = tests.filter((test) => test.status === "passed").length;
    const skipped = tests.filter((test) => test.status === "skipped").length;
    const rejected = tests.filter((test) => test.status !== "passed").length;
    const accepted =
      result.status === "passed" && tests.length > 0 && rejected === 0 && !this.#unassigned;
    const overallStatus: FullResult["status"] = accepted ? "passed" : "failed";
    const directory = reportDirectory();
    const junitCases = tests
      .map((test) => {
        const name = `${test.id}@${test.project}`;
        const failure =
          test.status === "passed"
            ? ""
            : '<failure message="Required acceptance result was not passed"/>';
        const skip = test.status === "skipped" ? "<skipped/>" : "";
        return `    <testcase name="${xml(name)}" time="${(test.durationMs / 1000).toFixed(3)}">${failure}${skip}</testcase>`;
      })
      .join("\n");
    const junit = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      `<testsuite name="deployed-site-acceptance" tests="${tests.length}" failures="${rejected}" skipped="${skipped}" status="${overallStatus}">`,
      junitCases,
      "</testsuite>",
      ""
    ].join("\n");
    const rows = tests
      .map(
        (test) =>
          `<li><code>${html(test.id)}@${html(test.project)}</code><strong>${html(test.status)}</strong><span>${(test.durationMs / 1000).toFixed(1)} s</span></li>`
      )
      .join("\n");
    const summary = `<!doctype html>
<html lang="en">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Deployed-site acceptance report</title>
  <style>body{font:16px system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem;color:#17212b}li{display:grid;grid-template-columns:1fr 8rem 5rem;gap:1rem;padding:.65rem 0;border-bottom:1px solid #d6dde4}strong{font-weight:700}</style>
  <h1>Deployed-site acceptance</h1>
  <p>Status: ${overallStatus} · Passed: ${passed} · Rejected: ${rejected} · Skipped: ${skipped}</p>
  <ul>${rows}</ul>
</html>
`;
    const machineReport = JSON.stringify(
      {
        schemaVersion: 1,
        suite: "deployed-site-acceptance",
        status: overallStatus,
        runnerStatus: result.status,
        tests: tests.map((test) => ({
          id: test.id,
          project: test.project,
          status: test.status,
          durationMs: test.durationMs
        }))
      },
      null,
      2
    );

    await mkdir(directory, { recursive: true, mode: 0o700 });
    await Promise.all([
      writeFile(
        resolve(directory, "cases.json"),
        JSON.stringify(
          tests.map(({ project, id, status }) => ({ id: `${project}/${id}`, status }))
        ),
        { mode: 0o600 }
      ),
      writeFile(resolve(directory, "results.json"), `${machineReport}\n`, { mode: 0o600 }),
      writeFile(resolve(directory, "junit.xml"), junit, { mode: 0o600 }),
      writeFile(resolve(directory, "index.html"), summary, { mode: 0o600 })
    ]);
    return { status: overallStatus };
  }
}
