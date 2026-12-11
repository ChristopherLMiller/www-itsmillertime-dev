import { describe, expect, it } from 'vitest';
import { formText } from './form-text.ts';

describe('formText', () => {
	it('returns the trimmed string value', () => {
		const fd = new FormData();
		fd.set('title', '  Hello  ');
		expect(formText(fd, 'title')).toBe('Hello');
	});

	it('returns an empty string for missing fields', () => {
		expect(formText(new FormData(), 'title')).toBe('');
	});

	it('returns an empty string for file entries', () => {
		const fd = new FormData();
		fd.set('title', new File(['x'], 'x.txt'));
		expect(formText(fd, 'title')).toBe('');
	});
});
