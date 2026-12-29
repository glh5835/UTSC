// Local build preflight only. No environment reads, deployment or HTTP calls.
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { stat } from 'node:fs/promises'
const project=fileURLToPath(new URL('../..',import.meta.url))
const generated=fileURLToPath(new URL('../../supabase/functions/_shared/weekly-render.generated.mjs',import.meta.url))
const source=fileURLToPath(new URL('../src/features/email/weeklyServerRender.ts',import.meta.url))
await build({entryPoints:[source],outfile:generated,bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,legalComments:'eof',sourcemap:false,logLevel:'warning'})
const bytes=(await stat(generated)).size
if(bytes>2_000_000)throw new Error('Unexpected weekly renderer size')
for(const name of ['weekly-dispatch','weekly-unsubscribe','weekly-webhook']){
  await build({absWorkingDir:project,entryPoints:[`supabase/functions/${name}/index.ts`],bundle:true,platform:'browser',format:'esm',target:'es2022',write:false,logLevel:'warning'})
}
console.log('Weekly renderer and 3 Edge entry points build-checked:',bytes,'bytes. No deployment.')
