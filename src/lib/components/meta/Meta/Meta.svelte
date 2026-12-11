<script lang="ts">
	import { page } from '$app/state';
	import { getMediaUrl } from '#lib/utils/media-url/index.ts';
	import { PUBLIC_FACEBOOK_APP_ID } from '$app/env/public';
	import { getSiteLayoutContext } from '#lib/query/siteLayoutContext.ts';
	import { pageMetaOverride } from '#lib/stores/pageMeta.ts';

	const siteLayout = getSiteLayoutContext();
	const siteMeta = $derived(siteLayout ? siteLayout().siteMeta : page.data.siteMeta);
	let meta = $derived({ ...($pageMetaOverride ?? page.data.meta) });

	function toAbsoluteUrl(url: string | null | undefined): string {
		if (!url || typeof url !== 'string') return '';
		return getMediaUrl(url, false);
	}

	function generateTitle(title: string | undefined) {
		if (typeof meta.title === 'string' && meta.title.trim()) {
			return meta.title;
		}
		// Home path will match all and return something random, make it deterministic
		if (page.url.pathname === '/') {
			return `${siteMeta?.siteMeta?.find((pageMeta: { title: string }) => pageMeta?.title.toLowerCase().includes('home'))?.title} | ItsMillerTime`;
		}

		// Check if there is a site meta object for the path
		const pageMeta = siteMeta?.siteMeta?.find((pageMeta: { path: string }) =>
			pageMeta?.path.includes(page.url.pathname)
		);

		if (pageMeta) {
			return `${pageMeta?.title} | ItsMillerTime`;
		}
		const fragment = typeof title === 'string' ? title.trim() : '';
		return fragment ? `${fragment} | ItsMillerTime` : 'ItsMillerTime';
	}

	function getImage(title: string): { url: string; width?: number; height?: number } {
		if (meta.image) {
			const og = meta.image.sizes?.['og'];
			const url = og?.url ?? meta.image.url;
			if (url) {
				const width = og?.width ?? meta.image.width;
				const height = og?.height ?? meta.image.height;
				// DEBUG: remove once OG image size is confirmed working
				return { url: toAbsoluteUrl(url), width: width ?? undefined, height: height ?? undefined };
			}
		}

		// Generate dynamic OG image with title
		const titleParts = generateTitle(title).split(' | ');
		const encodedTitle = encodeURIComponent(titleParts[0]);
		return { url: `${page.url.origin}/og-image?text=${encodedTitle}` };
	}

	function generateDescription(description: string | undefined) {
		if (typeof meta.description === 'string' && meta.description.trim()) {
			return meta.description;
		}
		// Home path will match all and return something random, make it deterministic
		if (page.url.pathname === '/') {
			return `${siteMeta?.siteMeta?.find((pageMeta: { title: string }) => pageMeta?.title.toLowerCase().includes('home'))?.description} | ItsMillerTime`;
		}

		// Check if there is a site meta object for the path
		const pageMeta = siteMeta?.siteMeta?.find((pageMeta: { path: string }) =>
			pageMeta?.path.includes(page.url.pathname)
		);
		return pageMeta?.description || description;
	}

	let pageTitle = $derived(generateTitle(meta?.metaTitle));
	let pageDescription = $derived(generateDescription(meta?.metaDescription));

	// Resolve OG image: prefer metaImage, fall back to getImage (uses meta.image)
	let pageImageInfo = $derived.by(() => {
		const img = meta?.metaImage ?? meta?.image;
		if (img) {
			const og = img.sizes?.['og'];
			const url = toAbsoluteUrl(og?.url ?? img.url);
			if (url) {
				const width = og?.width ?? img.width;
				const height = og?.height ?? img.height;
				return { url, width: width ?? undefined, height: height ?? undefined };
			}
		}
		return getImage(meta?.title ?? '');
	});
	let pageImage = $derived(pageImageInfo.url);
	let pageImageWidth = $derived(pageImageInfo.width);
	let pageImageHeight = $derived(pageImageInfo.height);
	let pageUrl = $derived(
		(typeof meta?.ogURL === 'string' && meta.ogURL.trim()) || meta?.canonicalURL
	);
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDescription} />
	<meta name="image" property="og:image" content={pageImage} />
	{#if meta?.canonicalURL}
		<link rel="canonical" href={meta?.canonicalURL} />
	{/if}

	<!-- OG -->
	<meta property="og:type" content="website" />
	{#if PUBLIC_FACEBOOK_APP_ID}
		<meta property="fb:app_id" content={PUBLIC_FACEBOOK_APP_ID} />
	{/if}
	<meta property="og:title" content={pageTitle} />
	<meta property="og:image" content={pageImage} />
	{#if pageImageWidth != null && pageImageHeight != null}
		<meta property="og:image:width" content={String(pageImageWidth)} />
		<meta property="og:image:height" content={String(pageImageHeight)} />
	{/if}
	<meta property="og:description" content={pageDescription} />
	{#if pageUrl}
		<meta property="og:url" content={pageUrl} />
	{/if}

	<!-- Twitter -->
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={pageDescription} />
	<meta name="twitter:site" content="@itsmiller_time" />
	<meta name="twitter:image" content={pageImage} />
</svelte:head>
