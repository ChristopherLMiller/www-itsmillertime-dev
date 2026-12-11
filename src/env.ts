import { defineEnvVars } from '@sveltejs/kit/env';

// `static` variables are inlined at build time (formerly $env/static/*); the rest are read at
// runtime (formerly $env/dynamic/*). Runtime values may be undefined: every caller falls back.
export const variables = defineEnvVars({
	PUBLIC_URL: { public: true, static: true },
	PUBLIC_PAYLOAD_URL: { public: true, static: true },
	PUBLIC_SHOP_URL: { public: true, schema: (input) => input },
	PUBLIC_STOREFRONT_URL: { public: true, schema: (input) => input },
	PUBLIC_AUTHENTIK_URL: { public: true, schema: (input) => input },
	PUBLIC_MEDUSA_ADMIN_URL: { public: true, schema: (input) => input },
	PUBLIC_COOLIFY_URL: { public: true, schema: (input) => input },
	PUBLIC_PLAUSIBLE_URL: { public: true, schema: (input) => input },
	PUBLIC_FACEBOOK_APP_ID: { public: true, static: true },
	SETTINGS_ENCRYPTION_KEY: { schema: (input) => input },
	ANTHROPIC_API_KEY: { schema: (input) => input },
	ANTHROPIC_MODEL: { schema: (input) => input },
	PAYLOAD_INTERNAL_URL: { static: true },
	PUBLIC_PAYLOAD_API_ENDPOINT: { public: true, static: true },
	PUBLIC_PAYLOAD_API_ENDPOINT_DEV: { public: true, static: true },
	MEDUSA_BACKEND_URL: { schema: (input) => input },
	MEDUSA_PUBLISHABLE_KEY: { schema: (input) => input },
	MEDUSA_REGION_ID: { schema: (input) => input },
	PAYLOAD_WEBHOOK_API_KEY: { schema: (input) => input },
	BGG_API_TOKEN: { schema: (input) => input },
	CLOCKIFY_API_KEY: { schema: (input) => input },
	CLOCKIFY_WORKSPACE_ID: { schema: (input) => input }
});
