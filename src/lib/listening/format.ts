import type { StatsRange } from './types.ts';

const numberFormat = new Intl.NumberFormat('en-US');

export function formatCount(n: number | null | undefined): string {
	return typeof n === 'number' ? numberFormat.format(n) : '—';
}

/** "3 min ago", "2 hr ago", "Yesterday", then a date. `now` is in ms. */
export function relativeTime(seconds: number | null, now: number): string {
	if (!seconds) return 'Just now';
	const diff = Math.max(0, now / 1000 - seconds);
	if (diff < 60) return 'Just now';
	if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
	if (diff < 86400) return `${Math.floor(diff / 3600)} hr ago`;
	if (diff < 172800) return 'Yesterday';
	const date = new Date(seconds * 1000);
	const sameYear = date.getFullYear() === new Date(now).getFullYear();
	return date.toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		...(sameYear ? {} : { year: 'numeric' })
	});
}

/** Short axis label for an activity bucket. ListenBrainz buckets in UTC. */
export function bucketLabel(range: StatsRange, fromTs: number): string {
	const date = new Date(fromTs * 1000);
	switch (range) {
		case 'this_week':
			return date.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
		case 'this_month':
			return String(date.getUTCDate());
		case 'this_year':
			return date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
		case 'all_time':
			return String(date.getUTCFullYear());
	}
}

/** 0 → "12a", 13 → "1p". */
export function hourLabel(hour: number): string {
	const h = hour % 12 === 0 ? 12 : hour % 12;
	return `${h}${hour < 12 ? 'a' : 'p'}`;
}

/** 0 → "12 am", 13 → "1 pm". */
export function hourName(hour: number): string {
	const h = hour % 12 === 0 ? 12 : hour % 12;
	return `${h} ${hour < 12 ? 'am' : 'pm'}`;
}

export const WEEKDAYS = [
	'Monday',
	'Tuesday',
	'Wednesday',
	'Thursday',
	'Friday',
	'Saturday',
	'Sunday'
] as const;
