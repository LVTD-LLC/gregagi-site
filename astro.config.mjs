import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

export default defineConfig({
  site: 'https://gregagi.com',
  output: 'server',
  markdown: {
    shikiConfig: {
      // Code blocks take their background from the site theme, so they need light and dark text colors.
      themes: { light: 'github-light-high-contrast', dark: 'github-dark' },
      defaultColor: 'dark',
    },
  },
  adapter: node({
    mode: 'standalone',
  }),
});
