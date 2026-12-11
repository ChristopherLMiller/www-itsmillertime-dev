<script lang="ts">
	import { page } from '$app/state';
	import NavButton from '#lib/components/navigation/NavButton/index.ts';
	import NavLink from '#lib/components/navigation/NavLink/index.ts';
	import { filterNavItems } from '#lib/components/navigation/visibility.ts';
	import { getSiteLayoutContext } from '#lib/query/siteLayoutContext.ts';

	const siteLayout = getSiteLayoutContext();
	let navigation = $derived(siteLayout ? siteLayout().navigation : page.data.navigation);
	let user = $derived(page.data.session?.user ?? null);
	let visibleNavItems = $derived(filterNavItems(navigation?.navItems ?? [], user));
</script>

<nav>
	<div class="nav-contents">
		{#each visibleNavItems as navItem}
			{#if navItem.childNodes && navItem.childNodes.length > 0}
				<NavButton {navItem} />
			{:else}
				<NavLink {navItem} />
			{/if}
		{/each}
	</div>
</nav>

<style lang="postcss">
	nav {
		grid-area: nav;
		position: sticky;
		top: var(--top-bar-offset);
		z-index: 999;
	}

	.nav-contents {
		margin-block-end: var(--top-bar-height);
		padding-inline: 0;
		background: var(--color-secondary-darker);
		display: none;
		justify-content: space-evenly;
		box-shadow:
			14px -14px 0px var(--color-primary),
			var(--box-shadow-elev-1);
		flex-wrap: wrap;
		margin-inline: auto;
		height: min-content;
		width: fit-content;

		@media (min-width: 768px) {
			display: flex;
			flex-wrap: nowrap;
			/* One row: 30px icon + 0.5rem padding top/bottom */
			min-height: calc(30px + 1rem);
		}
	}
</style>
