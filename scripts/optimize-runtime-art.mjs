import { createRequire } from 'node:module';
import { readFile,writeFile,readdir,mkdir } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
const require=createRequire(import.meta.url);
const sharp=require(process.env.SHADOW_SHARP_MODULE || 'D:/shadow-beneath-work/tools/node_modules/sharp');
const root=process.cwd(), staging='D:/shadow-beneath-work/optimized-art';
await mkdir(staging,{recursive:true});await mkdir('src/assets/optimized',{recursive:true});
async function files(dir){const out=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory()){if(e.name!=='assets')out.push(...await files(p));}else if(/\.(ts|css)$/.test(p))out.push(p);}return out;}
const sources=await files('src');const names=new Set();
for(const file of sources){const text=await readFile(file,'utf8');for(const m of text.matchAll(/(?:from\s+['"]\.\.\/assets\/(?:optimized\/)?|url\(['"]?\.\/assets\/(?:optimized\/)?)([^'"\)]+)\.(?:png|webp)/g))names.add(m[1]);}
const report=[];
for(const name of names){
 const input=await readFile('src/assets/'+name+'.png');const dest=staging+'/'+name+'.webp';
 await sharp(input).webp({quality:88,alphaQuality:100,effort:6}).toFile(dest);
 const encoded=await readFile(dest);const a=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});const b=await sharp(encoded).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 if(a.info.width!==b.info.width||a.info.height!==b.info.height)throw Error('dimensions changed '+name);
 let alphaMismatch=0,error=0,pixels=0;
 for(let i=0;i<a.data.length;i+=4){if(a.data[i+3]!==b.data[i+3])alphaMismatch++;if(a.data[i+3]>127){pixels++;for(let c=0;c<3;c++)error+=Math.abs(a.data[i+c]-b.data[i+c]);}}
 if(alphaMismatch)throw Error('alpha changed '+name+' '+alphaMismatch);
 const mae=error/Math.max(1,pixels*3);if(mae>8)throw Error('colour error too large '+name+' '+mae);
 await writeFile('src/assets/optimized/'+name+'.webp',encoded);
 report.push({name,before:input.length,after:encoded.length,width:a.info.width,height:a.info.height,alphaMismatch,mae,sha256:crypto.createHash('sha256').update(encoded).digest('hex')});
 console.log('PASS',name,Math.round(encoded.length/1024)+'KB','alpha exact',mae.toFixed(2));
}
for(const file of sources){const before=await readFile(file,'utf8');let text=before;for(const name of names){text=text.replaceAll('../assets/'+name+'.png','../assets/optimized/'+name+'.webp').replaceAll('./assets/'+name+'.png','./assets/optimized/'+name+'.webp');}if(text!==before)await writeFile(file,text);}
await writeFile('D:/shadow-beneath-work/reports/art-compression.json',JSON.stringify(report,null,2));
await writeFile('src/assets/optimized/manifest.json',JSON.stringify(report,null,2));
console.log('TOTAL',report.length,report.reduce((s,x)=>s+x.before,0),report.reduce((s,x)=>s+x.after,0));
