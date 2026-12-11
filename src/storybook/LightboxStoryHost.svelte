<script lang="ts">
	import Lightbox from '#lib/components/gallery/Lightbox/index.ts';
	import type { Media } from '#lib/types/payload-types.ts';

	let {
		images,
		initialIndex = 0
	}: {
		images: (Media & { galleryImageId?: number })[];
		initialIndex?: number;
	} = $props();

	let open = $state(true);
</script>

<Lightbox {images} {initialIndex} bind:open />
