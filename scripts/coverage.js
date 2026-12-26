/**
 * Overall coverage: unit/integration and database tests merged, UI included.
 * Fails below the floor. Raise the floor as coverage grows (target: 80%).
 * Needs Docker, or TEST_DATABASE_URL pointing to a disposable database.
 */
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { createCoverageMap } = require('istanbul-lib-coverage');

const FLOOR = { lines: 41, branches: 35, functions: 37 };

const INCLUDE = [
  '{app,components,lib,services,hooks,utils}/**/*.{ts,tsx}',
  'middleware.ts',
  '!**/*.d.ts',
];

function run(name, args) {
  const directory = path.join('coverage', name);
  execFileSync(
    process.execPath,
    [
      require.resolve('jest/bin/jest'),
      ...args,
      ...process.argv.slice(2),
      '--coverage',
      ...INCLUDE.map((glob) => `--collectCoverageFrom=${glob}`),
      // The floor below applies to the merged result, not to each run.
      '--coverageThreshold={}',
      '--coverageReporters=json',
      `--coverageDirectory=${directory}`,
    ],
    { stdio: 'inherit' }
  );
  return require(path.resolve(directory, 'coverage-final.json'));
}

const map = createCoverageMap({});
// Database tests last: their seed wipes the database.
map.merge(run('unit', []));
map.merge(run('db', ['--config', 'jest.config.db.js']));

const summary = map.getCoverageSummary().data;
let failed = false;
for (const [metric, floor] of Object.entries(FLOOR)) {
  const { pct, covered, total } = summary[metric];
  const below = pct < floor;
  failed ||= below;
  console.log(
    `${metric.padEnd(10)} ${pct}% (${covered}/${total}), floor ${floor}%${below ? '  BELOW FLOOR' : ''}`
  );
}
if (failed) process.exit(1);
