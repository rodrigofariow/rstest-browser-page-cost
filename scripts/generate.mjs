// Writes the synthetic app (src/generated) and its test files (tests/*.test.tsx).
// Deterministic: the same options always write the same files.
//
//   node scripts/generate.mjs [--files 150] [--widgets 1300] [--seed 42]
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    files: { type: 'string', default: '150' },
    widgets: { type: 'string', default: '1300' },
    seed: { type: 'string', default: '42' },
  },
});
const FILES = Number(values.files);
const WIDGETS = Number(values.widgets);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const mulberry32 = (seed) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const random = mulberry32(Number(values.seed));
// Acklam's rational approximation of the standard normal quantile function.
const normalQuantile = (p) => {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const tail = (q) =>
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  if (p < 0.02425) {
    return tail(Math.sqrt(-2 * Math.log(p)));
  }
  if (p > 1 - 0.02425) {
    return -tail(Math.sqrt(-2 * Math.log(1 - p)));
  }
  const q = p - 0.5;
  const r = q * q;
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
};
// Tests per file: the quantiles of a lognormal fitted to the largest project of the suite this
// models (199 files: median 6 tests, 75th percentile 12, 90th 23, 95th 35, mean 10.6, at most
// 157), in a seeded order. Quantiles instead of draws, so every --files and --seed gets the
// same distribution: 150 draws of a heavy tail land anywhere from a mean of 8 to 13.
const testCounts = Array.from({ length: FILES }, (_, index) =>
  Math.min(160, Math.max(1, Math.round(Math.exp(Math.log(6) + 1.05 * normalQuantile((index + 0.5) / FILES))))),
);
for (let index = testCounts.length - 1; index > 0; index -= 1) {
  const other = Math.floor(random() * (index + 1));
  [testCounts[index], testCounts[other]] = [testCounts[other], testCounts[index]];
}

const widget = (index) => `import { Box, Card, CardContent, Chip, LinearProgress, Stack, Typography } from '@mui/material';
import { useMemo } from 'react';

const BASE = ${index * 7 + 3};
const LABELS = [${Array.from({ length: 24 }, (_, k) => `'w${index}-label-${k}'`).join(', ')}];

const describeValue = (value: number): string => {
  switch (value % 12) {
${Array.from({ length: 12 }, (_, k) => `    case ${k}:\n      return \`\${LABELS[${(k * 5 + index) % 24}]}: \${(value * ${k + 2}).toFixed(${k % 3})}\`;`).join('\n')}
    default:
      return String(value);
  }
};

export function Widget${index}({ seed }: { seed: number }) {
  const values = useMemo(
    () =>
      Array.from(
        { length: ${4 + (index % 5)} },
        (_, k) => ((seed * ${index + 11} + k * ${(index % 13) + 3}) % 97) + BASE,
      ),
    [seed],
  );
  const total = values.reduce((sum, value) => sum + value, 0);
  return (
    <Card variant="outlined" data-widget="${index}">
      <CardContent>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="subtitle2">Widget ${index}</Typography>
          <Chip
            size="small"
            label={total % 2 === 0 ? 'even' : 'odd'}
            color={total % 3 === 0 ? 'primary' : 'default'}
          />
        </Stack>
        <LinearProgress variant="determinate" value={total % 100} />
        <Box component="ul" sx={{ m: 0, pl: 2 }}>
          {values.map((value, k) => (
            <li key={k}>{describeValue(value)}</li>
          ))}
        </Box>
      </CardContent>
    </Card>
  );
}
`;

const TEST_KINDS = [
  (seed) => `  it('shows the first row', async () => {
    render(<Screen seed={SEED} rowCount={100} widgetCount={WIDGETS} />);
    await expect.element(page.getByText('Row ${seed}-0', { exact: true })).toBeVisible();
  });`,
  (seed) => `  it('filters the rows by name', async () => {
    render(<Screen seed={SEED} rowCount={100} widgetCount={WIDGETS} />);
    await page.getByRole('textbox', { name: 'Search' }).fill('Row ${seed}-1');
    await expect.element(page.getByText('Row ${seed}-15', { exact: true })).toBeVisible();
    await expect.element(page.getByText('Row ${seed}-2', { exact: true })).toHaveCount(0);
  });`,
  (seed, test) => `  it('adds a row through the dialog', async () => {
    render(<Screen seed={SEED} rowCount={100} widgetCount={WIDGETS} />);
    await page.getByRole('button', { name: 'Add' }).click();
    await page.getByRole('textbox', { name: 'Name' }).fill('New ${seed}-${test}');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect.element(page.getByText('Saved New ${seed}-${test}')).toBeVisible();
  });`,
  () => `  it('selects a row', async () => {
    render(<Screen seed={SEED} rowCount={100} widgetCount={WIDGETS} />);
    await page.getByRole('checkbox', { name: 'Select row' }).first().click();
    await expect.element(page.getByText('1 row selected')).toBeVisible();
  });`,
  () => `  it('sorts by amount', async () => {
    render(<Screen seed={SEED} rowCount={100} widgetCount={WIDGETS} />);
    const cheapest = rowsFor(SEED, 100).sort((a, b) => a.amount - b.amount)[0];
    await page.getByRole('columnheader', { name: 'Amount' }).click();
    await expect.element(page.getByRole('row').nth(1)).toContainText(cheapest.name);
  });`,
  () => `  it('filters the rows by type', async () => {
    render(<Screen seed={SEED} rowCount={100} widgetCount={WIDGETS} />);
    await page.getByRole('combobox', { name: 'Type' }).click();
    await page.getByRole('option', { name: 'Beta' }).click();
    await expect.element(page.getByText('1–25 of 25')).toBeVisible();
  });`,
];

const testFile = (seed, tests, widgets) => `import { page } from '@rstest/browser';
import { afterEach, describe, expect, it } from '@rstest/core';

import { rowsFor } from '../src/app/data';
import { Screen } from '../src/app/Screen';
import { cleanup, render } from './support/render';

// Registered here, not in a shared helper's top level: with \`isolate: false\` a helper
// module is evaluated once per page, a test file once per file.
afterEach(cleanup);

const SEED = ${seed};
const WIDGETS = ${widgets};

describe('screen ${seed}', () => {
${Array.from({ length: tests }, (_, test) => TEST_KINDS[(seed + test) % TEST_KINDS.length](seed, test)).join('\n\n')}
});
`;

const widgetsDir = join(root, 'src/generated/widgets');
rmSync(join(root, 'src/generated'), { recursive: true, force: true });
mkdirSync(widgetsDir, { recursive: true });
for (let index = 0; index < WIDGETS; index++) {
  writeFileSync(join(widgetsDir, `Widget${index}.tsx`), widget(index));
}
writeFileSync(
  join(widgetsDir, 'index.ts'),
  Array.from({ length: WIDGETS }, (_, index) => `export { Widget${index} } from './Widget${index}';`).join('\n') + '\n',
);

const testsDir = join(root, 'tests');
for (const name of readdirSync(testsDir)) {
  if (name.endsWith('.test.tsx')) {
    rmSync(join(testsDir, name));
  }
}
let totalTests = 0;
for (let file = 0; file < FILES; file++) {
  const tests = testCounts[file];
  totalTests += tests;
  const widgets = 8 + Math.floor(random() * 32);
  writeFileSync(
    join(testsDir, `screen-${String(file).padStart(3, '0')}.test.tsx`),
    testFile(file, tests, widgets),
  );
}
console.info(`wrote ${WIDGETS} widgets and ${FILES} test files with ${totalTests} tests`);
