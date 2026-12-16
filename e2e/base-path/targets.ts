// The apps under test. Each target gets its own compose project and fixed
// host ports, so targets never collide.

export type TargetKind = 'binary' | 'image';

export interface Target {
	name: string;
	kind: TargetKind;
	/** Value given to EVIDENCE_BASE_PATH (build time for binaries, start-up for the image). */
	basePathEnv: string;
	/** The normalised base the app serves under: `''` or e.g. `/reports`. */
	base: string;
	/** Host port nginx publishes. */
	port: number;
	/** Host port for the `evidence dev` service (binary targets). */
	devPort: number;
}

export const TARGETS: Target[] = [
	{ name: 'binary-root', kind: 'binary', basePathEnv: '', base: '', port: 18101, devPort: 18111 },
	{
		name: 'binary-reports',
		kind: 'binary',
		basePathEnv: '/reports',
		base: '/reports',
		port: 18102,
		devPort: 18112
	},
	{ name: 'image-root', kind: 'image', basePathEnv: '', base: '', port: 18103, devPort: 18113 },
	{
		name: 'image-reports',
		kind: 'image',
		basePathEnv: '/reports',
		base: '/reports',
		port: 18104,
		devPort: 18114
	},
	{
		name: 'image-apps-bi',
		kind: 'image',
		// Trailing slash on purpose: the image normalises it.
		basePathEnv: '/apps/bi/',
		base: '/apps/bi',
		port: 18105,
		devPort: 18115
	}
];

/** Image tag the image targets run. CI passes the image it just built. */
export const IMAGE = process.env.E2E_IMAGE ?? 'evidence-serve:e2e';

/** Basic-auth credentials every target runs with. */
export const CREDENTIALS = { username: 'e2e', password: 'e2e-password' };

export const composeProject = (target: Target) => `evd-bp-${target.name}`;
