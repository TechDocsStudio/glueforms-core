import { createHash } from 'node:crypto';
import { build } from 'vite';
import { readFile, mkdir, writeFile, copyFile, rm, readdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const name = "core";
const outDir = resolve(root, 'dist');
const sourceDir = resolve(root, 'source');
await rm(outDir, { recursive: true, force: true });
await rm(sourceDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
await mkdir(resolve(sourceDir, 'shared'), { recursive: true });
for (const file of await readdir(resolve(root, name, 'src'))) {
  await writeFile(resolve(sourceDir, file), (await readFile(resolve(root, name, 'src', file), 'utf8')).replaceAll('../../shared/', './shared/'));
}
for (const file of await readdir(resolve(root, 'shared'))) await copyFile(resolve(root, 'shared', file), resolve(sourceDir, 'shared', file));
await build({configFile:false, root, logLevel:'warn', build:{outDir, emptyOutDir:false, target:'es2022', sourcemap:true, minify:false, lib:{entry:resolve(root,name,'src',name==='react'?'index.jsx':'index.js'),formats:['es'],fileName:()=> 'index.js'},rolldownOptions:{external:['react','react/jsx-runtime']}}});
await copyFile(resolve(root,name,'src/index.d.ts'),resolve(outDir,'index.d.ts'));
await copyFile(resolve(root,'shared/styles.css'),resolve(outDir,'styles.css'));
await copyFile(resolve(root,'shared/form.css'),resolve(outDir,'form.css'));
if (name === 'core') await build({configFile:false,root,logLevel:'warn',build:{outDir,emptyOutDir:false,target:'es2022',sourcemap:true,minify:true,lib:{entry:resolve(root,'core/src/auto.js'),formats:['iife'],name:'GlueFormsAuto',fileName:()=> 'auto.js'}}});
await copyFile(resolve(root,'vendor/altcha.js'),resolve(outDir,'altcha.js'));
await copyFile(resolve(root,'vendor/ALTCHA-LICENSE.txt'),resolve(outDir,'ALTCHA-LICENSE.txt'));
console.log(`Built @glueforms/${name}.`);

const integrity = async file => 'sha384-' + createHash('sha384').update(await readFile(resolve(outDir, file))).digest('base64');
await writeFile(resolve(root,'release-manifest.json'),JSON.stringify({
 schema:1, package:'@glueforms/core',version:JSON.parse(await readFile(resolve(root,'package.json'),'utf8')).version,
 publicationVerified:false,assets:{
  captcha:{file:'dist/altcha.js',url:null,integrity:await integrity('altcha.js')},
  form:{file:'dist/form.css',url:null,integrity:await integrity('form.css')},
  script:{file:'dist/auto.js',url:null,integrity:await integrity('auto.js')},
  style:{file:'dist/styles.css',url:null,integrity:await integrity('styles.css')}
 }
},null,2)+'\n');

await copyFile(resolve(root,'shared/booking.css'),resolve(outDir,'booking.css'));
await build({configFile:false,root,logLevel:'warn',build:{outDir,emptyOutDir:false,target:'es2022',sourcemap:false,minify:true,lib:{entry:resolve(root,'core/src/booking-auto.js'),formats:['iife'],name:'GlueFormsBookingAuto',fileName:()=> 'booking-auto.js'}}});

const bookingManifest = JSON.parse(await readFile(resolve(root,'release-manifest.json'),'utf8'));
bookingManifest.assets.bookingScript={file:'dist/booking-auto.js',url:null,integrity:await integrity('booking-auto.js')};
bookingManifest.assets.bookingStyle={file:'dist/booking.css',url:null,integrity:await integrity('booking.css')};
await writeFile(resolve(root,'release-manifest.json'),JSON.stringify(bookingManifest,null,2)+'\n');
