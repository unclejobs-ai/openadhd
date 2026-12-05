// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLlmsTxt from 'starlight-llms-txt';

const base = '/openadhd';

// https://astro.build/config
export default defineConfig({
	site: 'https://unclejobs-ai.github.io',
	base,
	redirects: {
		'/skills': `${base}/core/skills/`,
		'/limits': `${base}/core/guards-and-limits/`,
	},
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
			tableOfContents: {
				minHeadingLevel: 2,
				maxHeadingLevel: 3,
			},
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
				{
					label: 'Start',
					items: [
						{ label: 'Introduction', link: '/' },
						{ label: 'Quickstart', slug: 'quickstart' },
					],
				},
				{
					label: 'Use Cases',
					items: [
						{ label: 'Coding Agents', slug: 'use-cases/coding-agents' },
						{ label: 'Triage & Patterns', slug: 'use-cases/triage-and-patterns' },
						{ label: 'Active Learning', slug: 'use-cases/active-learning' },
					],
				},
				{
					label: 'Core',
					items: [
						{ label: 'Seven Skills', slug: 'core/skills' },
						{ label: 'Role Agents', slug: 'core/agents' },
						{ label: 'Guards & Limits', slug: 'core/guards-and-limits' },
						{ label: 'Stages & Gates', slug: 'core/stages-and-gates' },
					],
				},
				{
					label: 'Reference',
					items: [
						{ label: 'Repository Layout', slug: 'reference/repository-layout' },
						{ label: 'Frontmatter', slug: 'reference/frontmatter' },
						{ label: 'CLI & MCP', slug: 'reference/cli-and-mcp' },
						{ label: 'Adapters & Hooks', slug: 'reference/adapters' },
					],
				},
			],
		}),
	],
});
