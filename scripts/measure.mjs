// Runs `rstest run` once and prints one JSON line with the wall time, CPU time, CPU
// throttling and peak memory of the cgroup this process runs in. Run it in a cgroup of its
// own (scripts/bench.sh: a systemd scope; docker/run.sh: a container), so the numbers cover
// Node, the bundler, Playwright and every browser process, and nothing else.
//
// Chromium moves itself into a systemd scope of its own (`app-org.chromium.Chromium-<pid>.scope`)
// when it can reach the session D-Bus, which takes it out of the cgroup's limits and counters.
// The run gets no bus, and a run where a browser process left the cgroup fails.
//
//   node scripts/measure.mjs <label> [rstest args...]
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const [label, ...rstestArgs] = process.argv.slice(2);
const cgroupOf = (pid) => readFileSync(`/proc/${pid}/cgroup`, 'utf8').trim().split('\n')[0].split(':')[2];
const ownCgroup = cgroupOf('self');
const cgroup = join('/sys/fs/cgroup', ownCgroup);

const readOrNull = (path) => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
};
const descendantsOf = (rootPid) => {
  const children = new Map();
  for (const entry of readdirSync('/proc')) {
    const stat = /^\d+$/.test(entry) ? readOrNull(`/proc/${entry}/stat`) : null;
    if (stat === null) {
      continue;
    }
    const parentPid = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]);
    children.set(parentPid, [...(children.get(parentPid) ?? []), Number(entry)]);
  }
  const found = [];
  const queue = [rootPid];
  while (queue.length > 0) {
    for (const childPid of children.get(queue.shift()) ?? []) {
      found.push(childPid);
      queue.push(childPid);
    }
  }
  return found;
};
const cpuStat = () =>
  Object.fromEntries(
    readFileSync(join(cgroup, 'cpu.stat'), 'utf8')
      .trim()
      .split('\n')
      .map((line) => line.split(' '))
      .map(([key, value]) => [key, Number(value)]),
  );

mkdirSync('results/logs', { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const logPath = `results/logs/${label}-${stamp}.log`;
const log = createWriteStream(logPath);

const before = cpuStat();
const start = performance.now();
const child = spawn(
  process.execPath,
  [
    'node_modules/@rstest/core/bin/rstest.js',
    'run',
    ...(process.env.REPRO_TRACE === '1' ? ['--trace'] : []),
    ...rstestArgs,
  ],
  {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CI: 'true', FORCE_COLOR: '0', DBUS_SESSION_BUS_ADDRESS: 'disabled:' },
  },
);
const escaped = new Map();
const watchCgroups = setInterval(() => {
  for (const pid of descendantsOf(child.pid)) {
    const processCgroup = readOrNull(`/proc/${pid}/cgroup`)?.trim().split('\n')[0].split(':')[2];
    if (processCgroup !== undefined && processCgroup !== ownCgroup) {
      escaped.set(pid, processCgroup);
    }
  }
}, 1000);
let output = '';
for (const stream of [child.stdout, child.stderr]) {
  stream.on('data', (chunk) => {
    output += chunk;
    log.write(chunk);
  });
}
const rstestExitCode = await new Promise((resolve) => child.on('close', resolve));
clearInterval(watchCgroups);
const exitCode = escaped.size > 0 ? 1 : rstestExitCode;
const wallSeconds = (performance.now() - start) / 1000;
const after = cpuStat();
log.end();

const lastLine = (prefix) =>
  output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith(prefix))
    .at(-1) ?? null;

console.info(
  JSON.stringify({
    label,
    isolate: process.env.REPRO_ISOLATE !== 'false',
    prewarm: process.env.REPRO_PREWARM ?? 'default',
    workers: Number(process.env.REPRO_WORKERS ?? 3),
    exitCode,
    processesOutsideCgroup: [...new Set(escaped.values())],
    wallSeconds: Number(wallSeconds.toFixed(1)),
    cpuSeconds: Number(((after.usage_usec - before.usage_usec) / 1e6).toFixed(1)),
    throttledSeconds: Number(((after.throttled_usec - before.throttled_usec) / 1e6).toFixed(1)),
    peakMemoryGiB: Number((Number(readFileSync(join(cgroup, 'memory.peak'), 'utf8')) / 2 ** 30).toFixed(2)),
    testFiles: lastLine('Test Files'),
    tests: lastLine('Tests'),
    log: logPath,
  }),
);
if (escaped.size > 0) {
  console.error(`${escaped.size} processes left the measured cgroup; this run's numbers miss them`);
  process.exitCode = 1;
}
