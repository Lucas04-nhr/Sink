// Applies fork-only branding before `pnpm build`: the site title, the extra stylesheet and the icons. The
// upstream files are patched in the CI checkout instead of being edited in git, because a sync from
// upstream prefers upstream's side of any conflict and would silently drop such edits. Each patch
// fails the build when its anchor is gone, so an upstream refactor never ships unbranded by accident.
// Run it from the repository root.
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'

const SITE_TITLE = 'Sink self-hosted'

function patch(file, from, to) {
  const source = readFileSync(file, 'utf8')
  if (!source.includes(from))
    throw new Error(`Cannot patch ${file}: anchor not found: ${from}`)
  writeFileSync(file, source.replace(from, to))
  console.log(`Patched ${file}`)
}

patch('app/app.config.ts', 'title: \'Sink\',', `title: '${SITE_TITLE}',`)
// The page title is `<site title> - Link Shortener with Analytics` upstream; keep only the site title.
// eslint-disable-next-line no-template-curly-in-string -- the anchor is source code, not a template
patch('app/app.vue', 'title: `${title} - Link Shortener with Analytics`,', 'title,')

copyFileSync('.github/cloudflare/custom.css', 'app/assets/css/fork-custom.css')
patch('nuxt.config.ts', 'css: [\'@/assets/css/tailwind.css\']', 'css: [\'@/assets/css/tailwind.css\', \'@/assets/css/fork-custom.css\']')

// Replaces Sink's icons in public/ (tab icon, Apple touch icon, logo) with the fork's own.
for (const name of readdirSync('.github/cloudflare/icons')) {
  copyFileSync(`.github/cloudflare/icons/${name}`, `public/${name}`)
  console.log(`Replaced public/${name}`)
}
