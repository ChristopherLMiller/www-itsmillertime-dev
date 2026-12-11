<script lang="ts">
	import { browser } from '$app/env';
	import Lexical from '#lib/components/Lexical/index.ts';
	import Panel from '#lib/components/Panel/index.ts';
	import { cmsPageQueryOptions, queryKeys } from '#lib/query/queries.ts';
	import { queryPersistRestored, seedServerQueryData } from '#lib/query/seedServerQuery.ts';
	import { pageMetaOverride } from '#lib/stores/pageMeta.ts';
	import { createQuery, useQueryClient } from '@tanstack/svelte-query';
	import type { PageProps } from './$types';

	const { data }: PageProps = $props();
	const queryClient = useQueryClient();

	const query = createQuery(() => cmsPageQueryOptions(data.slug, data.initialPage));

	$effect(() => {
		if (!browser) return;
		void $queryPersistRestored;
		seedServerQueryData(queryClient, queryKeys.page(data.slug), data.initialPage);
	});

	const pageDoc = $derived(
		(query.isPlaceholderData ? data.initialPage : (query.data ?? data.initialPage))?.page
	);

	$effect(() => {
		pageMetaOverride.set(
			(query.isPlaceholderData ? data.initialPage : (query.data ?? data.initialPage))?.meta ?? null
		);

		return () => pageMetaOverride.set(null);
	});
</script>

<Panel hasPadding={true} hasBorder={true}>
	{#if pageDoc?.blocks}
		{#each pageDoc.blocks as block (block.id)}
			<Lexical data={block.block} />
		{/each}
	{/if}
</Panel>
