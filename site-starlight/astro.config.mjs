// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLlmsTxt from 'starlight-llms-txt';

// https://astro.build/config
export default defineConfig({
	site: 'https://unclejobs-ai.github.io',
	base: '/openadhd',
	integrations: [
		starlight({
			title: 'OpenAdhd',
			description: 'Keeps you and your coding agent on one thing until it ships.',
			logo: {
				light: './src/assets/logo-light.svg',
				dark: './src/assets/logo-dark.svg',
			},
			social: [
				{
					icon: 'github',
					label: 'GitHub',
					href: 'https://github.com/unclejobs-ai/openadhd',
				},
			],
			editLink: {
				baseUrl: 'https://github.com/unclejobs-ai/openadhd/edit/main/site-starlight/',
			},
			pagination: false,
			tableOfContents: false,
			expressiveCode: {
				defaultProps: {
					wrap: true,
					preserveIndent: true,
					hangingIndent: 2,
				},
			},
			customCss: ['./src/styles/paper.css'],
			plugins: [
				starlightLlmsTxt({
					projectName: 'OpenAdhd',
					description: 'Keeps you and your coding agent on one thing until it ships.',
				}),
			],
			sidebar: [
				{ label: 'Introduction', link: '/' },
				{ label: 'Quickstart', slug: 'quickstart' },
				{ label: 'Skills', slug: 'skills' },
				{ label: 'Limits', slug: 'limits' },
			],
		}),
	],
});
