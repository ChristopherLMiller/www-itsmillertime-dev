import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const file = fileURLToPath(new URL('package.json', import.meta.url));
const json = readFileSync(file, 'utf8');
const pkg = JSON.parse(json);

export default defineConfig({
	plugins: [
		sveltekit({
			// Consult https://svelte.dev/docs/kit/integrations
			// for more information about preprocessors
			preprocess: [vitePreprocess()],
			extensions: ['.svelte', '.svx'],
			// adapter-auto only supports some environments, see https://svelte.dev/docs/kit/adapter-auto for a list.
			// If your environment is not supported, or you settled on a specific environment, switch out the adapter.
			// See https://svelte.dev/docs/kit/adapters for more information about adapters.
			adapter: adapter(),

			// Production Node server: set BODY_SIZE_LIMIT (e.g. 16M in .env) so Web Share Target
			// multipart POSTs are not rejected by adapter-node before they reach routes (default 512K).
			// Web Share Target POSTs use multipart/form-data and often omit or mismatch `Origin`; SvelteKit
			// would otherwise return 403 "Cross-site POST form submissions are forbidden" in production.
			// `['*']` disables origin checks for form-like POSTs (see kit.csrf in SvelteKit docs).
			csrf: { trustedOrigins: ['*'] }
		})
	],
	define: { PKG: pkg },
	build: {
		// Small font subsets would otherwise be inlined into the render-blocking CSS.
		assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined)
	},
	server: {
		fs: {
			allow: [fileURLToPath(new URL('.', import.meta.url))]
		}
	},
	ssr: {
		noExternal: ['svelte-bricks']
	}
});
