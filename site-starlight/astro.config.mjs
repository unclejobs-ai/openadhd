// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// https://astro.build/config
export default defineConfig({
	integrations: [
		starlight({
			title: 'OpenAdhd',
			logo: {
				light: './src/assets/logo-light.svg',
				dark: './src/assets/logo-dark.svg',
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
			sidebar: [
				{ label: 'Introduction', link: '/' },
				{ label: 'Quickstart', slug: 'quickstart' },
				{ label: 'Skills', slug: 'skills' },
				{ label: 'Limits', slug: 'limits' },
			],
		}),
	],
});
