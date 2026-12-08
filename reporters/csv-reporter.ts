import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import * as fs from 'fs';
import * as path from 'path';

// Where the CSV is written (relative to the project root)
const OUTPUT = 'results/test-results.csv';

// Exploration tests are left out of the client report
const SKIP_TITLES = /^(DISCOVER|EXPLORE|OBSERVE)/i;

const stripAnsi = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '');
const cell = (v: string) => `"${String(v).replace(/"/g, '""')}"`;

type Row = {
  id: string; title: string; status: string; seconds: string;
  browser: string; remarks: string; error: string;
};

class CsvReporter implements Reporter {
  // Keep only the LAST attempt of each test (retries overwrite earlier ones)
  private last = new Map<string, { test: TestCase; result: TestResult }>();

  onTestEnd(test: TestCase, result: TestResult) {
    this.last.set(test.id, { test, result });
  }

  onEnd() {
    const rows: Row[] = [];
    const counts: Record<string, number> = {};

    for (const { test, result } of this.last.values()) {
      if (SKIP_TITLES.test(test.title)) continue;

      const outcome = test.outcome();
      const status =
        outcome === 'expected' ? 'Passed' :
        outcome === 'unexpected' ? 'Failed' :
        outcome === 'flaky' ? 'Flaky (passed on retry)' : 'Skipped';
      counts[status] = (counts[status] ?? 0) + 1;

      // Test ID = "TC-03d" etc. taken from the start of the test title
      const id = test.title.match(/TC-\d+[a-z]?/i)?.[0].toUpperCase() ?? '';

      // Annotations such as "observed max quantity: 10"
      const all = [...test.annotations, ...(((result as any).annotations) ?? [])];
      const remarks = [...new Set(all.map((a: any) => `${a.type}${a.description ? ': ' + a.description : ''}`))].join(' | ');

      // First two lines of each error, so the sheet stays readable
      const error = result.errors
        .map((e) => stripAnsi(e.message ?? '').split('\n').filter((l) => l.trim()).slice(0, 2).join(' '))
        .filter(Boolean)
        .slice(0, 3)
        .join(' | ')
        .slice(0, 400);

      rows.push({
        id,
        title: test.title,
        status,
        seconds: (result.duration / 1000).toFixed(1),
        browser: test.parent.project()?.name ?? '',
        remarks,
        error,
      });
    }

    // Sort by Test ID (TC-02, TC-03a, TC-03b ...); tests without an ID go last
    rows.sort((a, b) =>
      (a.id || '~').localeCompare(b.id || '~', undefined, { numeric: true }) ||
      a.title.localeCompare(b.title));

    const runTime = new Date().toLocaleString('en-GB');
    const header = ['Test ID', 'Title', 'Status', 'Duration (s)', 'Browser', 'Remarks / Observations', 'Error', 'Run time'];
    const lines = [
      header.map(cell).join(','),
      ...rows.map((r) =>
        [r.id, r.title, r.status, r.seconds, r.browser, r.remarks, r.error, runTime].map(cell).join(',')),
    ];

    fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
    // \uFEFF makes Excel read special characters (like Bangla) correctly
    fs.writeFileSync(OUTPUT, '\uFEFF' + lines.join('\r\n'), 'utf8');

    const summary = Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(', ');
    console.log(`\nCSV report written to ${OUTPUT}  (${summary})`);
  }
}

export default CsvReporter;