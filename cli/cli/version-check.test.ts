import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { VERSION } from './args.ts';

let home: string;
let cacheFile: string;
let fetchMock: ReturnType<typeof vi.fn>;
let logged: () => string;

function manifest(latest: string, minimum = '0.0.0') {
	return { latest, minimum, binaries: {} };
}

// The cache path is resolved from homedir() at import, so load the modules after pointing it
// at a temp dir.
async function load() {
	vi.resetModules();
	vi.doMock('os', async (importOriginal) => ({
		...(await importOriginal<typeof import('os')>()),
		homedir: () => home
	}));
	const { startupVersionCheck, isUpdateCheckDisabled } = await import('./version-check.ts');
	const { upgrade } = await import('./upgrade.ts');
	return { startupVersionCheck, isUpdateCheckDisabled, upgrade };
}

beforeEach(async () => {
	home = await mkdtemp(join(tmpdir(), 'evd-version-'));
	cacheFile = join(home, '.evd', 'version-cache.json');
	fetchMock = vi.fn(async () => Response.json(manifest('999.0.0')));
	vi.stubGlobal('fetch', fetchMock);
	vi.stubEnv('EVIDENCE_UPDATE_CHECK_DISABLED', undefined);
	const spies = (['log', 'error'] as const).map((m) =>
		vi.spyOn(console, m).mockImplementation(() => {})
	);
	vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
	logged = () => spies.flatMap((s) => s.mock.calls.flat()).join('\n');
});

afterEach(async () => {
	vi.doUnmock('os');
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
	await rm(home, { recursive: true, force: true });
});

describe('isUpdateCheckDisabled', () => {
	it('is on for any value except empty, 0 and false', async () => {
		const { isUpdateCheckDisabled } = await load();
		for (const value of ['1', 'true']) {
			expect(isUpdateCheckDisabled({ EVIDENCE_UPDATE_CHECK_DISABLED: value })).toBe(true);
		}
		expect(isUpdateCheckDisabled({})).toBe(false);
		for (const value of ['', '0', 'false']) {
			expect(isUpdateCheckDisabled({ EVIDENCE_UPDATE_CHECK_DISABLED: value })).toBe(false);
		}
	});

	it('is independent of the telemetry switches', async () => {
		const { isUpdateCheckDisabled } = await load();
		expect(isUpdateCheckDisabled({ EVIDENCE_TELEMETRY_DISABLED: '1', DO_NOT_TRACK: '1' })).toBe(
			false
		);
	});
});

describe('startupVersionCheck', () => {
	it('fetches the manifest and caches it when the switch is unset', async () => {
		const { startupVersionCheck } = await load();
		await startupVersionCheck();
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(JSON.parse(await readFile(cacheFile, 'utf-8')).latest).toBe('999.0.0');
	});

	it('makes no request and writes no cache when the switch is set', async () => {
		vi.stubEnv('EVIDENCE_UPDATE_CHECK_DISABLED', '1');
		const { startupVersionCheck } = await load();
		await startupVersionCheck();
		expect(fetchMock).not.toHaveBeenCalled();
		await expect(access(join(home, '.evd'))).rejects.toThrow();
	});

	it('reads the cache only when the switch is unset', async () => {
		// A cached minimum above this version prints an error, which shows the cache was read.
		await mkdir(join(home, '.evd'));
		const cached = JSON.stringify({ ...manifest('999.0.0', '999.0.0'), checkedAt: Date.now() });
		await writeFile(cacheFile, cached);
		const { startupVersionCheck } = await load();

		vi.stubEnv('EVIDENCE_UPDATE_CHECK_DISABLED', '1');
		await startupVersionCheck({ exitIfUnsupported: false });
		expect(logged()).toBe('');

		vi.stubEnv('EVIDENCE_UPDATE_CHECK_DISABLED', undefined);
		await startupVersionCheck({ exitIfUnsupported: false });
		expect(logged()).toContain('no longer supported');
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

describe('upgrade', () => {
	it('still checks for a new version when the switch is set', async () => {
		vi.stubEnv('EVIDENCE_UPDATE_CHECK_DISABLED', '1');
		// upgrade() deletes `<execPath>.old`; keep it away from the real runtime.
		const execPath = process.execPath;
		process.execPath = join(home, 'evidence');
		try {
			fetchMock.mockImplementation(async () => Response.json(manifest(VERSION)));
			const { upgrade } = await load();
			await upgrade();
		} finally {
			process.execPath = execPath;
		}
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(logged()).toContain('Already on the latest version');
	});
});
