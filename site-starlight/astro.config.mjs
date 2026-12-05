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
						{ label: 'Coding Agents & Solo Workflow', slug: 'use-cases/coding-agents' },
						{ label: 'Triage & Pattern Recovery', slug: 'use-cases/triage-and-patterns' },
						{ label: 'Active Learning While Building', slug: 'use-cases/active-learning' },
					],
				},
				{
					label: 'Core',
					items: [
						{ label: 'The Seven Skills', slug: 'core/skills' },
						{ label: 'Role Agents & Workflows', slug: 'core/agents' },
						{ label: 'Guards & Limits', slug: 'core/guards-and-limits' },
						{ label: 'Stages & Gates', slug: 'core/stages-and-gates' },
					],
				},
				{
					label: 'Reference',
					items: [
						{ label: 'Repository & State Layout', slug: 'reference/repository-layout' },
						{ label: 'Skill & Agent Frontmatter', slug: 'reference/frontmatter' },
						{ label: 'CLI & MCP Reference', slug: 'reference/cli-and-mcp' },
						{ label: 'Agent Adapters & Hooks', slug: 'reference/adapters' },
					],
				},
			],
		}),
	],
});
