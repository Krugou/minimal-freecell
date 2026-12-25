import { defineConfig } from 'vite';
import pwa from './pwa-plugin.js';

// Relative base: the build works at any path, including /<repo>/ on GitHub Pages.
export default defineConfig({ plugins: [pwa()], base: './' });
