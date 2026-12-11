import type { SiteMeta, SiteNavigation } from '#lib/types/payload-types.ts';

export interface LayoutCacheData {
	navigation: SiteNavigation;
	siteMeta: SiteMeta;
}
