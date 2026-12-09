// @ts-check
import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import starlight from '@astrojs/starlight';
import starlightLlmsTxt from 'starlight-llms-txt';

const base = '/openadhd';

const PUNCT_RE = /^([,.;:!?)\]]+)/;
const BREAKABLE_TOKEN_RE = /[-/:.=|_]/;
const CODE_TOK_MAX_LEN = 35;

/**
 * Keep trailing punctuation glued to inline <code> chips and prevent mid-token
 * line breaks inside short inline code tokens across narrow viewports and tables.
 */
function createGlueCodePunctuationPlugin() {
	/** @param {any} node @param {any} ctx */
	function visitCode(node, ctx) {
		let cur = ctx.parent(node);
		while (cur) {
			if (
				(cur.type === 'element' && cur.tagName === 'pre') ||
				((cur.type === 'mdxJsxFlowElement' || cur.type === 'mdxJsxTextElement') &&
					cur.name === 'pre')
			) {
				return;
			}
			cur = ctx.parent(cur);
		}
		if (Array.isArray(node.children)) {
			for (const child of node.children) {
				if (child.type !== 'text' || typeof child.value !== 'string') continue;
				const parts = child.value.split(/(\s+)/);
				let changed = false;
				const replacement = [];
				for (const part of parts) {
					if (!part) continue;
					if (
						!/^\s+$/.test(part) &&
						part.length <= CODE_TOK_MAX_LEN &&
						BREAKABLE_TOKEN_RE.test(part)
					) {
						changed = true;
						replacement.push({
							type: 'element',
							tagName: 'span',
							properties: { className: ['code-tok'] },
							children: [{ type: 'text', value: part }],
						});
					} else {
						replacement.push({ type: 'text', value: part });
					}
				}
				if (changed) {
					ctx.replaceNode(child, replacement);
				}
			}
		}
		const parent = ctx.parent(node);
		const idx = ctx.indexOf(node);
		if (!parent || idx === undefined || !Array.isArray(parent.children)) return;
		const next = parent.children[idx + 1];
		if (!next || next.type !== 'text' || typeof next.value !== 'string') return;
		const m = next.value.match(PUNCT_RE);
		if (!m) return;
		const punct = m[1];
		const rest = next.value.slice(punct.length);
		ctx.wrapNode(node, {
			type: 'element',
			tagName: 'span',
			properties: { className: ['code-glue'] },
			children: [{ type: 'text', value: punct }],
		});
		if (rest.length > 0) {
			ctx.replaceNode(next, { type: 'text', value: rest });
		} else {
			ctx.removeNode(next);
		}
	}

	return {
		name: 'glue-code-punctuation',
		element: { filter: ['code'], visit: visitCode },
		mdxJsxTextElement: { filter: ['code'], visit: visitCode },
	};
}

// https://astro.build/config
export default defineConfig({
	site: 'https://unclejobs-ai.github.io',
	base,
	markdown: {
		processor: satteri({
			hastPlugins: [createGlueCodePunctuationPlugin()],
		}),
	},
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
						{ label: 'Three Skills', slug: 'core/skills' },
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
