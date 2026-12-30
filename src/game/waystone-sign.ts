import Phaser from 'phaser';

import { getLocale } from './localization';
import type { RegionId } from './world-data';
import hq from '../assets/towers/hq.webp';
import oldTown from '../assets/towers/oldTown.webp';
import campus from '../assets/towers/campus.webp';
import harbor from '../assets/towers/harbor.webp';
import hill from '../assets/towers/hill.webp';

const art: Record<RegionId,string> = {hq,oldTown,campus,harbor,hill};
export function preloadTowers(scene: Phaser.Scene): void {
  for (const [id,url] of Object.entries(art)) {
    if (!scene.textures.exists('tower-'+id)) scene.load.image('tower-'+id,url);
  }
}

export function routeStyle(from:RegionId,to:RegionId): RegionId {
  return from==='harbor'||to==='harbor'?'harbor':to;
}

// The visible roof and caption extend beyond some of the original ground triggers.
export function hitsTower(point:{x:number;y:number},x:number,y:number):boolean {
  const dx=Math.abs(point.x-Math.max(116,Math.min(2284,x)));
  const dy=point.y-Math.max(127,Math.min(1522,y));
  return dy>=-124 && dy<=74 && dx<=(dy>12?108:51);
}

export function addWaystoneSign(scene:Phaser.Scene,parent:Phaser.GameObjects.Container, destination:string):void {
  const tip=getLocale()==='zh-Hans'?'靠近后点互动':'靠近後點互動';
  const controls=matchMedia('(pointer:coarse)').matches?tip:'E / '+(getLocale()==='zh-Hans'?'空格':'空格鍵');
  const sign=scene.add.text(0,47,controls,{
    fontFamily:'Noto Sans TC, Noto Sans SC, sans-serif',fontSize:'15px',
    color:'#e6d8b9',backgroundColor:'#091e2cde',padding:{x:10,y:4}
  }).setOrigin(.5,0).setName(destination);
  parent.add(sign);
}
