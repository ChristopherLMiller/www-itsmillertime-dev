<script lang="ts">
	import { browser } from '$app/env';
	import { onMount } from 'svelte';

	type DisqusProps = {
		identifier: string;
		title: string;
		url: string;
	};

	const { identifier, title, url }: DisqusProps = $props();

	const shortname = 'itsmillertimedev';

	/** Disqus brings its advertising partners' trackers, so it only loads when a reader asks. */
	let loaded = $state(false);

	function mountDisqus() {
		if (!browser) return;

		// Prevent duplicate embeds during navigation
		if (window.DISQUS) {
			window.DISQUS.reset({
				reload: true,
				config: function () {
					this.page.identifier = identifier;
					this.page.title = title;
					this.page.url = url;
				}
			});
			return;
		}

		window.disqus_config = function () {
			this.page.identifier = identifier;
			this.page.title = title;
			this.page.url = url;
		};

		const d = document;
		const s = d.createElement('script');
		s.src = `https://${shortname}.disqus.com/embed.js`;
		s.setAttribute('data-timestamp', Date.now().toString());
		s.async = true;
		d.body.appendChild(s);
	}

	function showComments() {
		loaded = true;
		mountDisqus();
	}

	onMount(() => {
		// Already loaded earlier in this visit, or the link points at a comment.
		if (window.DISQUS || /^#(comment-|disqus_thread)/.test(location.hash)) showComments();
	});
</script>

<div class="disqus-wrapper" class:loaded>
	{#if !loaded}
		<div class="disqus-prompt">
			<button type="button" class="font-oswald" onclick={showComments}>Show comments</button>
			<p>Comments are provided by Disqus, which may use cookies and tracking.</p>
		</div>
	{/if}
	<div id="disqus_thread"></div>
</div>

<style lang="postcss">
	.disqus-wrapper {
		background: rgba(228, 228, 228, 1);
		color: rgb(100, 26, 18, 1);
		border: var(--border-width) solid var(--color-tertiary);
		border-radius: 4px;
		padding: 1rem;

		:global(a) {
			background: rgba(228, 228, 228, 1);
			color: rgb(100, 26, 18, 1);
		}
	}

	.loaded #disqus_thread {
		min-height: 20rem;
	}

	.disqus-prompt {
		text-align: center;

		button {
			background: var(--color-primary);
			color: var(--color-white, #fff);
			border: none;
			border-radius: 4px;
			padding: 0.6rem 1.5rem;
			font-size: 1.2rem;
			cursor: pointer;
		}

		p {
			margin: 0.75rem 0 0;
			font-size: 0.9rem;
		}
	}
</style>
