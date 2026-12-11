<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import GalleryAlbumPolaroid from './GalleryAlbumPolaroid.svelte';
	import { storybookImageMedia } from '../../../../storybook/fixtures';
	import type { GalleryGridMedia } from '#lib/utils/gallery-image-display/index.ts';

	const cachedMedia: GalleryGridMedia = {
		...storybookImageMedia,
		isNsfw: false,
		needsProxy: false,
		galleryImageId: 1
	};

	const { Story } = defineMeta({
		title: 'Components/Gallery/GalleryAlbumPolaroid',
		component: GalleryAlbumPolaroid,
		tags: ['autodocs'],
		args: {
			galleryImageId: 1,
			cachedMedia,
			albumIsNsfw: false,
			useProxy: false
		}
	});
</script>

<Story name="CachedMedia" />

<Story name="HasShopListing" args={{ hasShopListing: true }} />
