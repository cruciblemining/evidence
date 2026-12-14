import { describe, expect, it } from 'vitest';
import { normaliseBasePath } from './base-path.js';

describe('normaliseBasePath', () => {
	it.each([
		[undefined, ''],
		['', ''],
		['/reports', '/reports'],
		['/reports/', '/reports'],
		['/apps/reports', '/apps/reports'],
		['/apps/bi/', '/apps/bi'],
		['/__evidence_base_path__', '/__evidence_base_path__']
	])('accepts %j as %j', (input, expected) => {
		expect(normaliseBasePath(input)).toBe(expected);
	});

	it.each([
		'reports',
		'https://host/reports',
		'/',
		'/a/../b',
		'/a?b',
		'/a#b',
		'/a%20b',
		'/a b',
		'/a//b',
		'/reports//',
		'/.'
	])('rejects %j with a message naming the variable and value', (input) => {
		expect(() => normaliseBasePath(input)).toThrow(
			new RegExp(
				`EVIDENCE_BASE_PATH.*${JSON.stringify(input).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`
			)
		);
	});
});
