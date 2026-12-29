import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {expect,it} from 'vitest';
const manifest=JSON.parse(readFileSync('src/assets/optimized/manifest.json','utf8')) as Array<{name:string;width:number;height:number;alphaMismatch:number;sha256:string;before:number;after:number}>;
function dimensions(bytes:Buffer):number[]{
  expect(bytes.toString('ascii',0,4)).toBe('RIFF');expect(bytes.toString('ascii',8,12)).toBe('WEBP');
  for(let offset=12;offset+8<bytes.length;){
    const kind=bytes.toString('ascii',offset,offset+4),data=offset+8;
    if(kind==='VP8X')return[bytes.readUIntLE(data+4,3)+1,bytes.readUIntLE(data+7,3)+1];
    if(kind==='VP8 ')return[bytes.readUInt16LE(data+6)&0x3fff,bytes.readUInt16LE(data+8)&0x3fff];
    if(kind==='VP8L'){const bits=bytes.readUInt32LE(data+1);return[(bits&0x3fff)+1,((bits>>>14)&0x3fff)+1];}
    const size=bytes.readUInt32LE(offset+4);offset+=8+size+(size%2);
  }
  throw Error('Missing WebP frame');
}
for(const image of manifest)it(`preserves animation crop coordinates and approved encoded bytes: ${image.name}`,()=>{
  const source=readFileSync(`src/assets/${image.name}.png`),encoded=readFileSync(`src/assets/optimized/${image.name}.webp`);
  expect(dimensions(encoded)).toEqual([source.readUInt32BE(16),source.readUInt32BE(20)]);
  expect(dimensions(encoded)).toEqual([image.width,image.height]);
  expect(createHash('sha256').update(encoded).digest('hex')).toBe(image.sha256);
  expect(image.alphaMismatch).toBe(0);expect(encoded.length).toBeLessThan(source.length);
});
