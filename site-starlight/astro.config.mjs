// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// https://astro.build/config
export default defineConfig({
	integrations: [
		starlight({
			title: 'OpenAdhd',
			pagination: false,
			tableOfContents: false,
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
