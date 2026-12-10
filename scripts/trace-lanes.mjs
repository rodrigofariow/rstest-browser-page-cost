// Reads an `rstest run --trace` JSON file and prints, per worker: the files it ran, its busy
// time and when it finished; and for the run: the per-file `prepare` and `tests` totals and the
// average number of files in flight.
//
// The trace has one lane per test file and no worker or page id (1.0.0-beta.2), so the workers
// are rebuilt: a worker starts its next file about 2 ms after the last one ended, so each file
// goes to the worker whose last file ended closest before it started. More workers than
// `pool.maxWorkers` means that failed.
//
//   node scripts/trace-lanes.mjs .rstest/trace-*.json
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

// Trace timestamps have a resolution of 1 ms.
const HANDOVER_TOLERANCE_US = 3_000;

for (const path of process.argv.slice(2)) {
  const { traceEvents } = JSON.parse(readFileSync(path, 'utf8'));
  const files = new Map();
  for (const event of traceEvents) {
    if (event.ph === 'X' && event.cat === 'phase' && event.args?.testPath) {
      const file = files.get(event.args.testPath) ?? {};
      file[event.name] = event;
      files.set(event.args.testPath, file);
    }
  }
  const spans = [...files.values()]
    .filter((file) => file.prepare && file.tests)
    .map((file) => ({
      start: file.prepare.ts,
      end: file.tests.ts + file.tests.dur,
      prepare: file.prepare.dur / 1e6,
      tests: file.tests.dur / 1e6,
    }))
    .sort((a, b) => a.start - b.start);
  const runStart = spans[0].start;
  const runEnd = Math.max(...spans.map((span) => span.end));
  const inFlight = spans.reduce((sum, span) => sum + (span.end - span.start), 0) / (runEnd - runStart);
  const sum = (values) => values.reduce((total, value) => total + value, 0);

  const workers = [];
  for (const span of spans) {
    const free = workers
      .filter((worker) => worker.end <= span.start + HANDOVER_TOLERANCE_US)
      .sort((a, b) => Math.abs(span.start - a.end) - Math.abs(span.start - b.end))[0];
    const worker = free ?? { end: 0, spans: [] };
    if (!free) {
      workers.push(worker);
    }
    worker.spans.push(span);
    worker.end = span.end;
  }

  console.info(`${basename(path)}: ${spans.length} files over ${((runEnd - runStart) / 1e6).toFixed(1)} s`);
  console.info(
    `  prepare ${sum(spans.map((span) => span.prepare)).toFixed(1)} s, tests ${sum(spans.map((span) => span.tests)).toFixed(1)} s, files in flight ${inFlight.toFixed(2)} on average`,
  );
  for (const [index, worker] of workers.entries()) {
    const busy = sum(worker.spans.map((span) => (span.end - span.start) / 1e6));
    console.info(
      `  worker ${index + 1}: ${worker.spans.length} files, busy ${busy.toFixed(1)} s, done at ${((worker.end - runStart) / 1e6).toFixed(1)} s`,
    );
  }
}
