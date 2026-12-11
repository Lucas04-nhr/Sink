// Merges .github/cloudflare/wrangler.override.json into wrangler.deploy.jsonc, which
// `pnpm deploy:config` generates from upstream's wrangler.jsonc and the DEPLOY_* values. Keeping the
// overrides outside the upstream file means a sync from upstream can never overwrite them. Run it
// from the repository root after `pnpm deploy:config`.
import { readFileSync, writeFileSync } from 'node:fs'

// deploy:config writes plain JSON, so JSON.parse is enough.
const base = JSON.parse(readFileSync('wrangler.deploy.jsonc', 'utf8'))
const override = JSON.parse(readFileSync('.github/cloudflare/wrangler.override.json', 'utf8'))

// Top-level keys of the override replace the generated values as a whole.
writeFileSync('wrangler.deploy.jsonc', `${JSON.stringify({ ...base, ...override }, null, 2)}\n`)
console.log('Updated wrangler.deploy.jsonc with overrides:', Object.keys(override).join(', '))
