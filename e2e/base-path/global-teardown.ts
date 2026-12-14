// Safety net: whatever happened to the workers, leave no stack running.
import { execFileSync } from 'node:child_process';
import { leftoverProjects } from './stack.ts';

export default function globalTeardown() {
	for (const project of leftoverProjects()) {
		execFileSync(
			'docker',
			[
				'compose',
				'--project-name',
				project,
				'down',
				'--volumes',
				'--remove-orphans',
				'--timeout',
				'5'
			],
			{
				stdio: 'inherit'
			}
		);
	}
}
