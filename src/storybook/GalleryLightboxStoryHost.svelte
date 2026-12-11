<script lang="ts">
	import GalleryLightboxContent from '#lib/components/gallery/GalleryLightboxContent/index.ts';
	import { getMediaUrl } from '#lib/utils/media-url/index.ts';
	import type { GalleryAlbum, Media } from '#lib/types/payload-types.ts';
	import { fn } from 'storybook/test';

	let {
		gallery,
		image = undefined,
		index = 0,
		total = 1,
		useProxy = false
	}: {
		gallery: GalleryAlbum;
		image?: Media;
		index?: number;
		total?: number;
		useProxy?: boolean;
	} = $props();

	const imageSrc = $derived(image?.url ? getMediaUrl(image.url, useProxy) : null);
</script>

<GalleryLightboxContent
	{gallery}
	{image}
	{index}
	{total}
	{imageSrc}
	isLoaded={true}
	placeholderSrc={null}
	onImageLoad={fn()}
	onClose={fn()}
	onPrevious={fn()}
	onNext={fn()}
	hasPrevious={false}
	hasNext={false}
	galleryImageId={1}
	{useProxy}
/>
