import { defineConfig } from '@playwright/test';
import { CREDENTIALS, TARGETS } from './targets.ts';

// One scenario suite, run once per target (see targets.ts). Tags:
//   @binary  CLI binary only (startup URL, `evidence dev`, docs/validate parity)
//   @image   container image only (restart, invalid value, read-only rootfs)
//   @ci      the subset GitHub CI runs against the image
export default defineConfig({
	testDir: './tests',
	globalTeardown: './global-teardown.ts',
	// Targets share Docker and fixed ports per target; one worker keeps each
	// stack to a single owner.
	workers: 1,
	fullyParallel: false,
	retries: 0,
	timeout: 60_000,
	expect: { timeout: 10_000 },
	reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
	use: {
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		httpCredentials: { ...CREDENTIALS, send: 'always' }
	},
	projects: TARGETS.map((target) => ({
		name: target.name,
		grepInvert: target.kind === 'binary' ? /@image/ : /@binary/,
		use: {
			target,
			baseURL: `http://localhost:${target.port}`
		}
	}))
});
