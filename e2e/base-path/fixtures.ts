// Shared test fixtures: the per-target stack, container logs on failure, and
// the same-origin catch-all every page test gets for free.

import { test as base, expect, type Response } from '@playwright/test';
import { down, logs, up } from './stack.ts';
import { TARGETS, type Target } from './targets.ts';

export const SENTINEL = '__evidence_base_path__';

const TEXT_TYPES = /^(text\/|application\/(javascript|json|geo\+json|manifest\+json|xml))/;

interface SeenResponse {
	url: string;
	status: number;
	problem?: string;
}

type WorkerFixtures = { target: Target; stack: void };
type TestFixtures = {
	/** Path under the target's base: under('/detail') is '/reports/detail' on /reports. */
	under: (p: string) => string;
	/** Same-origin responses the page saw; asserted after each test. */
	sameOrigin: SeenResponse[];
	containerLogs: void;
};

export const test = base.extend<TestFixtures, WorkerFixtures>({
	target: [TARGETS[0], { option: true, scope: 'worker' }],

	// One stack per target per worker (workers: 1, so per target). Torn down
	// with `down -v` however the worker ends; globalTeardown sweeps leftovers.
	stack: [
		async ({ target }, use) => {
			await up(target);
			try {
				await use();
			} finally {
				down(target);
			}
		},
		{ scope: 'worker', auto: true, timeout: 180_000 }
	],

	under: async ({ target }, use) => {
		await use((p: string) => `${target.base}${p}`);
	},

	containerLogs: [
		async ({ target }, use, testInfo) => {
			await use();
			if (testInfo.status !== testInfo.expectedStatus) {
				await testInfo.attach('container-logs.txt', {
					body: logs(target),
					contentType: 'text/plain'
				});
			}
		},
		{ auto: true }
	],

	// Catch-all: every same-origin request any page makes must be under
	// /<base>/ and must not fail. On image targets, no response may leak the
	// build sentinel in a header or a text body.
	sameOrigin: [
		async ({ page, target, baseURL }, use) => {
			const origin = new URL(baseURL!).origin;
			const seen: SeenResponse[] = [];
			const pending: Promise<void>[] = [];

			const check = async (response: Response) => {
				const url = new URL(response.url());
				if (url.origin !== origin) return;
				const entry: SeenResponse = { url: response.url(), status: response.status() };
				seen.push(entry);
				if (target.base && !url.pathname.startsWith(`${target.base}/`)) {
					entry.problem = `outside ${target.base}/`;
				} else if (response.status() >= 400) {
					entry.problem = `HTTP ${response.status()}`;
				}
				if (target.kind === 'image') {
					const headers = await response.allHeaders();
					if (Object.entries(headers).some(([k, v]) => `${k}: ${v}`.includes(SENTINEL))) {
						entry.problem = 'sentinel in headers';
					}
					const type = headers['content-type'] ?? '';
					if (TEXT_TYPES.test(type) && response.status() < 300) {
						const body = await response.text().catch(() => '');
						if (body.includes(SENTINEL)) entry.problem = 'sentinel in body';
					}
				}
			};
			page.on('response', (r) => pending.push(check(r)));

			await use(seen);

			await Promise.all(pending);
			const problems = seen.filter((s) => s.problem);
			expect(
				problems.map((p) => `${p.problem}: ${p.url}`),
				'same-origin requests must stay under the base and succeed'
			).toEqual([]);
		},
		{ auto: true }
	]
});

export { expect };
