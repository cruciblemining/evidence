import { describe, expect, it } from 'vitest';
import { reportFilename } from './report-filename';

describe('reportFilename', () => {
	it.each([
		['/', '', 'home'],
		['/detail', '', 'detail'],
		['/sales/q3', '', 'sales-q3'],
		['/reports/', '/reports', 'home'],
		['/reports', '/reports', 'home'],
		['/reports/detail', '/reports', 'detail'],
		['/reports/sales/q3', '/reports', 'sales-q3'],
		['/apps/bi/', '/apps/bi', 'home']
	])('%s under base %j is %s', (pathname, base, expected) => {
		expect(reportFilename(pathname, base)).toBe(expected);
	});
});
