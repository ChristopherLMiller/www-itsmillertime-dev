<script lang="ts">
	import SecretField from '#lib/components/admin/SecretField.svelte';
	import { cloneSiteSettings, patchSiteSettings } from '#lib/settings/client.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	// svelte-ignore state_referenced_locally
	let draft = $state(data.settings ? cloneSiteSettings(data.settings) : null);
	let saving = $state(false);
	let errorMessage = $state<string | null>(null);
	let successMessage = $state<string | null>(null);

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (!draft) return;
		saving = true;
		errorMessage = null;
		successMessage = null;
		try {
			const saved = await patchSiteSettings({ listenbrainz: draft.listenbrainz });
			draft = cloneSiteSettings(saved);
			successMessage = 'ListenBrainz settings saved.';
		} catch (err) {
			errorMessage = err instanceof Error ? err.message : 'Failed to save ListenBrainz settings.';
		} finally {
			saving = false;
		}
	}
</script>

<svelte:head>
	<title>ListenBrainz settings | itsMillerTime.dev</title>
</svelte:head>

<div class="admin-page">
	{#if data.loadError || !draft}
		<div class="admin-page__head">
			<h1>ListenBrainz</h1>
		</div>
		<p class="message error" role="alert">{data.loadError ?? 'Settings are unavailable.'}</p>
	{:else}
		<form class="admin-form" onsubmit={save}>
			<div class="admin-page__head">
				<h1>ListenBrainz</h1>
				<div class="admin-actions">
					<button type="submit" class="submit-btn" disabled={saving}>
						{saving ? 'Saving…' : 'Save'}
					</button>
				</div>
			</div>
			{#if errorMessage}
				<div class="message error" role="alert">{errorMessage}</div>
			{/if}
			{#if successMessage}
				<div class="message success" role="status">{successMessage}</div>
			{/if}
			<section class="admin-block">
				<h2>Connection</h2>
				<div class="admin-form--fields">
					<label class="field" for="listenbrainz-username">
						<span>Username</span>
						<input
							id="listenbrainz-username"
							type="text"
							autocomplete="off"
							spellcheck="false"
							bind:value={draft.listenbrainz.username}
							disabled={saving}
						/>
					</label>
					<SecretField
						id="listenbrainz-token"
						label="User token (optional)"
						bind:value={draft.listenbrainz.token}
						disabled={saving}
					/>
				</div>
			</section>
		</form>
	{/if}
</div>
