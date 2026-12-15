// Produce one self-contained HTML from Vite's output, without a service worker or a CDN.
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('../dist/app/', import.meta.url)
const files = readdirSync(new URL('assets/', root))
function asset(name) {
  if (!files.includes(name)) throw new Error('Unknown asset')
  return readFileSync(new URL('assets/' + name, root))
}
const graph = files.find((name) => /^synthetic-graph\.v1-.*\.json$/.test(name))
if (!graph || !asset(graph).equals(readFileSync(new URL('../demo/synthetic-graph.v1.json', import.meta.url))))
  throw new Error('Bundled demo bytes differ from source')

const notices = [
  'react',
  'react-dom',
  'scheduler',
  'zod',
  'lucide-react',
  '@fontsource-variable/space-grotesk',
  '@fontsource/ibm-plex-mono',
].map((pkg) => pkg + '\n' + readFileSync(join('node_modules', pkg, 'LICENSE'), 'utf8'))
const licenses = [readFileSync('NOTICE', 'utf8'), readFileSync('LICENSE', 'utf8'), ...notices].join('\n\n')
writeFileSync(new URL('LICENSES.txt', root), licenses)
const html = readFileSync(new URL('index.html', root), 'utf8')
  .replace(/<link rel="stylesheet"[^>]+href="\.\/assets\/([^"]+)">/, (_, name) => {
    const css = asset(name)
      .toString()
      .replace(
        /url\((?:["'])?\.\/([\w.-]+\.(woff2?))(?:["'])?\)/g,
        (_, file, ext) => 'url(data:font/' + ext + ';base64,' + asset(file).toString('base64') + ')',
      )
    if (/url\((?!data:)/.test(css)) throw new Error('External asset in stylesheet')
    return '<style>' + css + '</style>'
  })
  .replace(
    /<script type="module"[^>]+src="\.\/assets\/([^"]+)"><\/script>/,
    (_, name) =>
      '<script type="module">' +
      asset(name)
        .toString()
        .replace(/<\/script/gi, '<\\/script') +
      '</script>',
  )
  .replace(
    '</body>',
    () =>
      '<script type="application/octet-stream" id="offline-graph">' +
      asset(graph).toString('base64') +
      '</script><template id="licenses">' +
      licenses.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</template></body>',
  )
if (!html.includes('<style>') || !html.includes('<script type="module">') || html.includes('src="./assets/'))
  throw new Error('Expected exactly one stylesheet and one module')
writeFileSync(new URL('../dist/Helios-Urban-Grid.html', import.meta.url), html)
for (const file of ['LICENSE', 'NOTICE']) {
  copyFileSync(join('node_modules', 'context-bridge-core', file), join('dist', 'upstream', file))
}
