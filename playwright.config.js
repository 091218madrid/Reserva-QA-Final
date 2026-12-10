const { defineConfig } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const systemChrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const localChromiumChannel = process.platform === "win32" && fs.existsSync(systemChrome)
  ? "chrome"
  : undefined;
const evidenceRoot = process.env.QA_EVIDENCE_ROOT
  ? path.join(path.resolve(process.env.QA_EVIDENCE_ROOT), "ui")
  : "qa-deliverables/04-ui-e2e";

module.exports = defineConfig({
  testDir: "./tests/ui",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  reporter: [
    ["html", { outputFolder: path.join(evidenceRoot, "html-report"), open: "never" }],
    ["json", { outputFile: path.join(evidenceRoot, "results.json") }]
  ],
  outputDir: path.join(evidenceRoot, "test-results"),
  preserveOutput: "failures-only",
  use: {
    baseURL: "http://127.0.0.1:4500",
    browserName: "chromium",
    channel: localChromiumChannel,
    headless: true,
    screenshot: "only-on-failure",
    trace: "retain-on-failure"
  }
});
