<script module>
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import NowPlayingStoryWrapper from '../../../storybook/NowPlayingStoryWrapper.svelte';

	const { Story } = defineMeta({
		title: 'Components/NowPlaying',
		component: NowPlayingStoryWrapper,
		tags: ['autodocs']
	});
</script>

<Story name="MockedApi" />
