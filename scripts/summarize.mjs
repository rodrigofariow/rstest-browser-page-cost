// Prints the median of each configuration's passing runs, and its change against `isolated`.
// A failed run (a failing test, or a process that left the measured cgroup) is only counted.
//
//   node scripts/summarize.mjs results/results.jsonl
import { readFileSync } from 'node:fs';

const runs = readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line));
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const byLabel = Map.groupBy(runs, (run) => run.label);
const metrics = ['wallSeconds', 'cpuSeconds', 'throttledSeconds', 'peakMemoryGiB'];
const passing = (labelRuns) => labelRuns.filter((run) => run.exitCode === 0);
const medians = new Map(
  [...byLabel].map(([label, labelRuns]) => [
    label,
    passing(labelRuns).length === 0
      ? null
      : Object.fromEntries(
          metrics.map((metric) => [metric, median(passing(labelRuns).map((run) => run[metric]))]),
        ),
  ]),
);
const baseline = medians.get('isolated');
const change = (value, base) =>
  base ? ` (${value >= base ? '+' : ''}${(((value - base) / base) * 100).toFixed(1)}%)` : '';

console.info('| configuration | runs | failed runs | wall | CPU | CPU throttled | peak memory |');
console.info('| --- | --- | --- | --- | --- | --- | --- |');
for (const [label, values] of medians) {
  const labelRuns = byLabel.get(label);
  const failed = labelRuns.length - passing(labelRuns).length;
  if (values === null) {
    console.info(`| ${label} | ${labelRuns.length} | ${failed} | – | – | – | – |`);
    continue;
  }
  console.info(
    `| ${label} | ${labelRuns.length} | ${failed} | ${values.wallSeconds.toFixed(1)} s${change(values.wallSeconds, baseline?.wallSeconds)} | ${values.cpuSeconds.toFixed(0)} CPU-s${change(values.cpuSeconds, baseline?.cpuSeconds)} | ${values.throttledSeconds.toFixed(0)} s | ${values.peakMemoryGiB.toFixed(2)} GiB${change(values.peakMemoryGiB, baseline?.peakMemoryGiB)} |`,
  );
}
