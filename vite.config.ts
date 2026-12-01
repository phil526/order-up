import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The single-file build puts the whole game (about 14 MB of script) in <head>, so the browser shows
// a blank white page until every byte has arrived. Moving it to the end of <body> lets the small
// "please stand by" page in index.html appear first. A module script runs after the page is read
// either way, so nothing else changes.
const scriptLast = (): Plugin => ({
  name: 'script-last',
  enforce: 'post',
  generateBundle(_, bundle) {
    for (const file of Object.values(bundle)) {
      if (file.type !== 'asset' || !file.fileName.endsWith('.html')) continue;
      const html = String(file.source);
      const from = html.indexOf('<script type="module"'), to = html.indexOf('</script>', from) + '</script>'.length;
      const body = html.lastIndexOf('</body>');
      if (from < 0 || to < from || body < to) continue;
      file.source = html.slice(0, from) + html.slice(to, body) + html.slice(from, to) + '\n' + html.slice(body);
    }
  },
});

// One self-contained index.html so the game can be shared as a single file.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile(), scriptLast()],
  assetsInclude: ['**/*.glb'],
  build: { target: 'es2020', assetsInlineLimit: 100000000, chunkSizeWarningLimit: 4000 },
});
