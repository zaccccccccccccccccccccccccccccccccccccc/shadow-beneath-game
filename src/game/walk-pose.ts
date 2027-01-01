import type Phaser from 'phaser';
import {getSideWalkSprite, getVerticalWalkRow, type PlayerFacing} from './player-animation';
import {getPlayerVerticalRuntimeModel} from './player-vertical-metrics';

// Bake once at twice display resolution. Contract the stride under the hips
// without distorting the head, then lift the trailing boot as the legs pass.
export function walkPose(scene:Phaser.Scene,sprite:Phaser.GameObjects.Sprite,face:PlayerFacing,distance:number){
  const step=distance%192;
  const lift=Math.sin(step*Math.PI/96)**2;
  const key='investigator-pass';
  const side=face==='left'||face==='right';
  if(side){
    const pose=getSideWalkSprite(face,distance);
    const slot=Math.floor(step/12)%4;
    if(slot===1||slot===2){
      sprite.setTexture('player-side-approved',pose.frame).setFlipX(pose.flipX).setOrigin(.5,1)
        .setScale(180/627).setPosition(pose.offsetX,4-3*lift);
      return;
    }
    const frame=(pose.frame+(slot===3?1:0))%4;
    if(!scene.textures.exists(key)){
      const tex=scene.textures.createCanvas(key,1440,360)!;
      const ctx=tex.context;
      for(let i=0;i<4;i++){
        const src=scene.textures.getFrame('player-side-approved',i);
        const anchor=[332.5,275.5,333.5,278.5][i];
        for(let y=0;y<627;y++){
          const t=Math.max(0,Math.min(1,(y-319)/220));
          const scale=360/627*(1-t*(i%2?.2:.42));
          ctx.drawImage(src.source.image as HTMLImageElement,src.cutX,src.cutY+y,627,1,
            i*360+180-anchor*scale,Math.floor(y*360/627),627*scale,1);
        }
        tex.add(i,0,360*i,0,360,360);
      }
      tex.refresh();
    }
    sprite.setTexture(key,frame).setFlipX(pose.flipX).setOrigin(.5,1).setScale(.5).setPosition(0,4-3*lift);
  }else if(step%96>=64){
    sprite.setTexture('player-walk-cycle',face==='front'?0:3).setFlipX(false).setOrigin(.5,1)
      .setScale(180/313).setPosition(0,-3*lift);
  }else{
    const m=getPlayerVerticalRuntimeModel(face,getVerticalWalkRow(distance)===1?'a':'b');
    sprite.setTexture(m.textureKey,m.frameName).setFlipX(false).setOrigin(.5,1)
      .setScale(m.scale).setPosition(m.offsetX,m.offsetY-3*lift);
  }
}
