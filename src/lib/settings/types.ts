import type { SitePrompt } from './prompts';

export type SiteSettingsView = {
	ai: {
		provider: 'anthropic' | 'openai';
		model: string;
		apiKey: string;
		prompts: SitePrompt[];
	};
	listenbrainz: {
		username: string;
		token: string;
	};
	email: {
		resendApiKey: string;
		fromAddress: string;
		fromName: string;
	};
};

export type SiteSettingsPatch = {
	ai?: SiteSettingsView['ai'];
	listenbrainz?: SiteSettingsView['listenbrainz'];
	email?: SiteSettingsView['email'];
};
