<script lang="ts">
	import { page } from '$app/state';
	import pkg from '../../../../package.json';

	const feeds = [
		{ href: '/articles/rss.xml', label: 'Articles RSS' },
		{ href: '/models/rss.xml', label: 'Models RSS' }
	];

	let submitting = $state(false);
	let success = $state(false);
	let error = $state<string | null>(null);
	function subdomainFromHostname(host: string): string | null {
		if (host === 'localhost') return null;

		const parts = host.split('.').filter(Boolean);
		if (parts.length <= 2) return null;

		const sub = parts.slice(0, -2).join('.');
		if (!sub || sub === 'www') return null;
		return sub;
	}

	let pullRequestNumber = $derived(subdomainFromHostname(page.url.hostname));

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		const form = e.target as HTMLFormElement;
		const formData = new FormData(form);

		submitting = true;
		error = null;

		try {
			const res = await fetch('/api/contact', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: formData.get('name'),
					email: formData.get('email'),
					message: formData.get('message')
				})
			});

			const data = await res.json();

			if (!res.ok) {
				error = data.error ?? 'Failed to send message';
				return;
			}

			success = true;
			form.reset();
		} catch {
			error = 'Failed to send message. Please try again.';
		} finally {
			submitting = false;
		}
	}
</script>

<footer>
	<div class="footer-content">
		<section class="block contact" aria-labelledby="footer-contact">
			<h2 id="footer-contact">Contact Me</h2>
			<p class="intro">Questions, ideas, or anything else I can help with? Drop me a line.</p>

			<form onsubmit={handleSubmit}>
				<div class="field">
					<label for="contact-name">Name</label>
					<input
						type="text"
						id="contact-name"
						name="name"
						autocomplete="name"
						required
						disabled={submitting}
					/>
				</div>

				<div class="field">
					<label for="contact-email">Email</label>
					<input
						type="email"
						id="contact-email"
						name="email"
						autocomplete="email"
						required
						disabled={submitting}
					/>
				</div>

				<div class="field wide">
					<label for="contact-message">Message</label>
					<textarea id="contact-message" name="message" rows="3" required disabled={submitting}
					></textarea>
				</div>

				<div class="form-foot wide">
					{#if error}
						<p class="form-error" role="alert">{error}</p>
					{:else if success}
						<p class="form-success" role="status">Thanks! Your message has been sent.</p>
					{/if}
					<button type="submit" class="submit-btn" disabled={submitting}>
						{submitting ? 'Sending...' : 'Send'}
					</button>
				</div>
			</form>
		</section>

		<div class="side">
			<section class="block" aria-labelledby="footer-follow">
				<h2 id="footer-follow">Follow Me</h2>
				<ul class="icons">
					<li>
						<a href="https://github.com/ChristopherLMiller" target="_blank" rel="noreferrer">
							<img
								src="https://cdn.itsmillertime.dev/6/github_a145b04078.svg"
								alt=""
								width="28"
								height="28"
								decoding="async"
							/>
							<span>GitHub</span>
						</a>
					</li>
					<li>
						<a
							href="https://www.linkedin.com/in/christopher-l-miller/"
							target="_blank"
							rel="noreferrer"
						>
							<img
								src="https://cdn.itsmillertime.dev/6/linkedin_3376a13066.svg"
								alt=""
								width="28"
								height="28"
								decoding="async"
							/>
							<span>LinkedIn</span>
						</a>
					</li>
					<li>
						<a href="https://www.instagram.com/moose51789/" target="_blank" rel="noreferrer">
							<img
								src="https://cdn.itsmillertime.dev/6/instagram_a24a931e4d.svg"
								alt=""
								width="28"
								height="28"
								decoding="async"
							/>
							<span>Instagram</span>
						</a>
					</li>
					<li>
						<a
							href="https://www.youtube.com/channel/UCn0P6xSTSYMML80hwj7FDZg"
							target="_blank"
							rel="noreferrer"
						>
							<img
								src="https://cdn.itsmillertime.dev/6/youtube_df6751d4bb.svg"
								alt=""
								width="28"
								height="28"
								decoding="async"
							/>
							<span>YouTube</span>
						</a>
					</li>
					{#each feeds as feed (feed.href)}
						<li>
							<a href={feed.href} type="application/rss+xml">
								<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
									<rect width="24" height="24" rx="5" fill="#f26522" />
									<circle cx="6.5" cy="17.5" r="2" fill="#fff" />
									<path
										d="M4.5 10.5a9 9 0 0 1 9 9M4.5 5a14.5 14.5 0 0 1 14.5 14.5"
										fill="none"
										stroke="#fff"
										stroke-width="2.6"
										stroke-linecap="round"
									/>
								</svg>
								<span>{feed.label}</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>

			<section class="block" aria-labelledby="footer-usage">
				<h2 id="footer-usage">Usage</h2>
				<p class="fine-print">
					Use of this site constitutes your agreement to our
					<a href="/privacy-policy">Privacy Policy</a>. The material on this site may not be
					reproduced, distributed, transmitted, cached or otherwise used, except with prior written
					permission of Its Miller Time Dev.
				</p>
			</section>
		</div>
	</div>
	<div class="bottom-bar">
		<span>&copy; 2017–{new Date().getFullYear()}</span>
		<span>
			ItsMillerTime | v{pkg.version}{#if pullRequestNumber}-PR{pullRequestNumber}{/if}
		</span>
	</div>
</footer>

<style lang="postcss">
	footer {
		grid-area: footer;
		background: var(--color-tertiary-lighter);
		display: grid;
		margin-block-start: 3rem;
		grid-template-areas: 'l-margin footer-content r-margin' 'footer-bottom-bar footer-bottom-bar footer-bottom-bar';
		grid-template-columns:
			[l-margin] minmax(var(--side-margins), auto) [footer-content] minmax(0px, 1200px)
			[r-margin] minmax(var(--side-margins), auto);
		box-shadow: var(--box-shadow-elev-1);
		font-family: var(--font-roboto);
		font-weight: 300;
		font-size: 1.05rem;
		line-height: 1.55;
	}

	.footer-content {
		grid-area: footer-content;
		display: grid;
		gap: 2.25rem 3.5rem;
		padding: 2.5rem 1.25rem;
		color: var(--color-tertiary-darker);

		@media (min-width: 760px) {
			grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
			padding-block: 3rem;
		}
	}

	.side {
		display: flex;
		flex-direction: column;
		gap: 2rem;
	}

	.block h2 {
		margin: 0 0 0.75rem;
		font-family: var(--font-oswald);
		font-size: 1.45rem;
		font-weight: 500;
		line-height: 1.2;
		letter-spacing: 0.15em;
		text-transform: uppercase;
		color: var(--color-primary-darker);
	}

	.block p {
		margin: 0;
	}

	.block .intro {
		margin-block-end: 1.1rem;
	}

	form {
		display: grid;
		gap: 0.9rem 1rem;

		@media (min-width: 480px) {
			grid-template-columns: 1fr 1fr;
		}
	}

	.wide {
		grid-column: 1 / -1;
	}

	.field {
		label {
			display: block;
			margin-block-end: 0.3rem;
			font-size: 0.85rem;
			font-weight: 500;
			letter-spacing: 0.08em;
			text-transform: uppercase;
			color: var(--color-tertiary-darkest);
		}

		input,
		textarea {
			width: 100%;
			padding: 0.55rem 0.75rem;
			border: 2px solid var(--color-tertiary-lightest);
			border-radius: 4px;
			font-family: var(--font-roboto);
			font-size: 1.05rem;
			background: var(--color-white-lightest);
			color: var(--color-tertiary-darkest);
			box-sizing: border-box;

			&:focus {
				outline: none;
				border-color: var(--color-primary);
			}

			&:disabled {
				opacity: 0.7;
			}
		}

		textarea {
			display: block;
			resize: vertical;
			min-height: 6rem;
		}
	}

	.form-foot {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 1rem;

		p {
			margin-inline-end: auto;
			font-size: 0.95rem;
		}
	}

	.form-error {
		color: var(--color-primary-darker);
	}

	.form-success {
		color: oklch(0.4 0.15 145);
	}

	.submit-btn {
		padding: 0.55rem 1.75rem;
		border: 2px solid var(--color-primary);
		border-radius: 4px;
		background: var(--color-primary);
		color: var(--color-white-lightest);
		font-family: var(--font-roboto);
		font-size: 1.05rem;
		font-weight: 500;
		cursor: pointer;
		transition: all 0.2s ease;

		&:hover:not(:disabled) {
			background: var(--color-primary-darker);
			border-color: var(--color-primary-darker);
		}

		&:disabled {
			opacity: 0.7;
			cursor: not-allowed;
		}
	}

	.icons {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.6rem;
		margin: 0;
		padding: 0;
		list-style: none;

		a {
			display: flex;
			align-items: center;
			gap: 0.65rem;
			padding: 0.55rem 0.75rem;
			border: 2px solid var(--color-tertiary-lightest);
			border-radius: 4px;
			background: rgb(255 255 255 / 0.35);
			color: var(--color-tertiary-darkest);
			font-family: var(--font-oswald);
			font-size: 1.05rem;
			font-weight: 400;
			letter-spacing: 0.06em;
			text-decoration: none;
			transition:
				border-color 0.2s ease,
				background 0.2s ease;

			&:hover,
			&:focus-visible {
				border-color: var(--color-primary);
				background: rgb(255 255 255 / 0.6);
			}

			&:hover img,
			&:hover svg {
				transform: rotate(360deg);
			}
		}

		img,
		svg {
			flex: none;
			display: block;
			width: 28px;
			height: 28px;
			transition: transform 0.5s ease-in-out;
		}
	}

	.fine-print {
		font-size: 0.95rem;
		color: var(--color-tertiary-darkest);
	}

	.bottom-bar {
		view-timeline: --footer-version-bar block;
		grid-area: footer-bottom-bar;
		background: var(--color-tertiary-darker);
		font-size: var(--fs-xs);
		font-family: var(--font-permanent-marker);
		line-height: 1em;
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
		padding-inline: 2rem;
		height: var(--top-bar-height);
		box-shadow: var(--box-shadow-elev-1);
	}

	@media (prefers-reduced-motion: reduce) {
		.icons img,
		.icons svg,
		.icons a {
			transition: none;
		}
	}
</style>
