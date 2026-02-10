import { defineConfig } from 'vite';

// https://vitejs.dev/config/
export default defineConfig({
    // IMPORTANT: Set this to your repository name if you're deploying to GitHub Pages
    // For example, if your repo is 'my-valentine-project', set it to '/my-valentine-project/'
    base: './',
    build: {
        outDir: 'dist',
    }
});
