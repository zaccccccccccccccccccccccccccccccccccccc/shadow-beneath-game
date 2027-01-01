import office from '../assets/visual/office.webp';
import entrance from '../assets/visual/doorway.webp';
import badgeArt from '../assets/visual/pass.webp';
import fileArt from '../assets/visual/case.webp';
import Phaser from 'phaser';
import { isDialogueVoiceEnabled, setDialogueVoiceEnabled } from './dialogue-voice';
import { trackSceneLoading, sceneAssetsFailed } from './scene-loading';
import tutorialBackground from '../assets/optimized/tutorial-courtyard.webp';
import protagonistBust from '../assets/optimized/character-protagonist-expressions.webp';
import mentorBust from '../assets/optimized/rong-jie-expressions.webp';
import { prologueCards } from './scene-flow';
import { getPlayerName } from './profile';
import { getLocale, localizedText, prologueCopy, t } from './localization';
import { setMusicZone } from './music';
import { wrapCjkText } from './text-layout';
import { createBrowserPrologueSpeech, createProloguePlayback, selectPrologueVoices } from './prologue-voice';

const WIDTH = 1600;
const HEIGHT = 900;

const TITLE_FONT = 'Georgia, "Songti TC", PMingLiU, SimSun, serif';

export class IntroScene extends Phaser.Scene {
  private index = 0;
  private transitioning = false;
  private advancing = false;
  private reducedMotion = false;
  private voiceEnabled = false;
  private playback?: ReturnType<typeof createProloguePlayback>;
  private controls?: HTMLDivElement;
  private card!: Phaser.GameObjects.Container;

  constructor() { super('intro'); }

  preload(): void {
    trackSceneLoading(this);
    this.load.image('intro-courtyard', tutorialBackground);
    this.load.image('doorway',entrance);
    this.load.image('office',office);
    this.load.image('badge-art',badgeArt);
    this.load.image('file-art',fileArt);
    this.load.spritesheet('intro-player-bust', protagonistBust, { frameWidth: 724, frameHeight: 724 });
    this.load.spritesheet('intro-mentor-bust', mentorBust, { frameWidth: 724, frameHeight: 724 });
  }

  create(): void {
    if (sceneAssetsFailed(this)) { this.scene.pause(); return; }
    document.body.dataset.bootStage = 'intro-create';
    this.index = 0;
    this.transitioning = false;
    this.advancing = false;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.voiceEnabled = isDialogueVoiceEnabled();
    this.playback = createProloguePlayback({ advance: () => this.advance(), speech: createBrowserPrologueSpeech() });
    this.createControls();
    setMusicZone('tutorial');
    document.body.dataset.gameUi = 'intro';
    this.createSetting();
    this.card = this.add.container(0, 0).setDepth(10);
    this.showCard();
    if (!this.reducedMotion) this.cameras.main.fadeIn(520, 7, 16, 25);
    window.dispatchEvent(new CustomEvent('under-shadow-intro-ready'));
  }

  private createSetting(): void {
    const background = this.add.image(WIDTH / 2, HEIGHT / 2, 'intro-courtyard').setTint(0x929b9f);
    // Cover using the source aspect ratio; Phaser scale is relative to source pixels.
    const coverScale = Math.max(WIDTH / background.width, HEIGHT / background.height);
    background.setScale(coverScale);
    if (!this.reducedMotion) {
      this.tweens.add({ targets: background, scaleX: coverScale * 1.035, scaleY: coverScale * 1.035,
        duration: 60000, ease: 'Sine.InOut' });
    }
    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x090e14, 0.57);
    const shade = this.add.graphics();
    // Small opacity steps also render in the Canvas compatibility renderer.
    for (let i = 0; i < 32; i++) {
      shade.fillStyle(0x090d12, 0.12 + 0.84 * i / 31);
      shade.fillRect(0, 260 + i * 16, WIDTH, 16);
    }

    const light = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    light.fillStyle(0xe8c891, 0.045);
    light.beginPath().moveTo(1010, 68).lineTo(1160, 68).lineTo(800, 750).lineTo(420, 750).closePath().fillPath();
    light.fillStyle(0xe8c891, 0.035);
    light.beginPath().moveTo(1220, 68).lineTo(1300, 68).lineTo(1100, 750).lineTo(880, 750).closePath().fillPath();
    if (!this.reducedMotion) {
      this.tweens.add({ targets: light, alpha: 0.62, duration: 5800, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      const rain = this.add.graphics({ y: -80 });
      for (let i = 0; i < 64; i++) {
        const x = (i * 173) % WIDTH;
        const y = (i * 97) % HEIGHT;
        rain.lineStyle(i % 3 === 0 ? 2 : 1, 0xc9d4dc, i % 3 === 0 ? 0.17 : 0.09);
        rain.lineBetween(x, y, x - 12, y + 42);
      }
      // Tile the falling streaks behind the dialogue, with the letterbox hiding the edges.
      this.tweens.add({ targets: rain, x: -24, y: 4, duration: 960, repeat: -1, ease: 'Linear' });
    }
    const sill = this.add.graphics();
    sill.fillStyle(0x100f10, 0.68);
    sill.beginPath().moveTo(0, 740).lineTo(WIDTH, 700).lineTo(WIDTH, 790).lineTo(0, 790).closePath().fillPath();
    sill.lineStyle(2, 0xb9aa8c, 0.16);
    sill.lineBetween(0, 740, WIDTH, 700);
    // Foreground window edge, kept clear of both complete bust silhouettes.
    this.add.rectangle(1574, 420, 18, 710, 0x080b0f, 0.86);
    this.add.rectangle(WIDTH / 2, 34, WIDTH, 68, 0x06090d).setDepth(30);
    this.add.rectangle(WIDTH / 2, 834, WIDTH, 132, 0x06090d).setDepth(30);
    localizedText(this, 96, 100, t('gameTitle'), {
      fontFamily: TITLE_FONT, fontSize: '36px', color: '#e7e2d8', letterSpacing: 6,
    });
    localizedText(this, 98, 154, t('prologueLocation'), { fontSize: '18px', color: '#b1b3b3', letterSpacing: 2 });
    localizedText(this, 1504, 110, 'CCAC / PROLOGUE', {
      fontFamily: 'Georgia, serif', fontSize: '16px', color: '#b7aa93', letterSpacing: 3,
    }).setOrigin(1, 0);
  }

  private showCard(): void {
    const item = prologueCards[this.index];
    this.card.iterate((child: Phaser.GameObjects.GameObject) => this.tweens.killTweensOf(child));
    this.card.removeAll(true);
    const isMentor = item.actor === 'rong-jie';
    const speakerName = isMentor ? item.speaker : getPlayerName();
    const shot = this.add.image(800,450,this.index===0?'doorway':'office').setDisplaySize(1600,900);
    this.card.add(shot);
    if (!this.reducedMotion){
      const zoom = this.index === 0 ? 1.22 : 1.04;
      this.tweens.add({targets:shot,scaleX:shot.scaleX*zoom,scaleY:shot.scaleY*zoom,
        x:this.index===0?690:800,y:470,duration:this.index===0?4400:6600,ease:'Sine.InOut'});
    }
    if(this.index>=2 && this.index<=3){
      const pass=this.index===2;
      const file=this.add.container(800,395).setAngle(pass?-5:3);
      const sourceKey=pass?'badge-art':'file-art';
      const cutout=sourceKey+'-paper';
      const height=pass?373:520;
      if(!this.textures.exists(cutout)){
        const paper=this.textures.createCanvas(cutout,1000,height*2);
        if(paper){
          const ctx=paper.context;
          ctx.save();
          ctx.scale(2,2);
          ctx.beginPath();
          if(pass){
            ctx.roundRect(15,26,470,291,26);
            ctx.roundRect(199,0,98,62,9);
          }else{
            ctx.roundRect(27,54,413,421,13);
            ctx.roundRect(192,8,75,76,16);
            ctx.roundRect(448,130,39,313,19);
          }
          ctx.clip();
          ctx.drawImage(this.textures.get(sourceKey).getSourceImage() as HTMLImageElement,0,0,500,height);
          ctx.restore();
          paper.refresh();
        }
      }
      const art=this.add.image(0,0,this.textures.exists(cutout)?cutout:sourceKey).setDisplaySize(500,height);
      file.add(art);
      const label=(x:number,y:number,copy:string,size:number,color='#432b1b')=>{
        const line=localizedText(this,x,y,copy,{fontSize:size+'px',color,fontStyle:'bold'}).setOrigin(.5);
        if(line.width>174)line.setScale(174/line.width);
        file.add(line);
      };
      if(pass){
        label(72,-53,t('prologueBadge'),18);
        label(72,0,getPlayerName(),33);
        label(72,61,'VISITOR   /   017',17);
      }else{
        label(-12,-121,t('prologueFile'),38);
        label(-12,-60,t('prologueApproval'),24);
        label(-12,-16,'04 / 03   →   04 / 21',21);
        label(-12,114,getLocale()==='zh-Hans'?'收件日已有批文编号':'收件日已有批文編號',18,'#7b3723');
        label(-12,49,t('prologueDays'),56,'#922e21');
        const mark=this.add.graphics().lineStyle(3,0x922e21).strokeEllipse(-12,49,185,83);
        file.add(mark);
      }
      this.card.add(file);
      if(!this.reducedMotion)this.tweens.add({targets:file,y:362,angle:0,duration:650,ease:'Cubic.Out'});
      else file.setY(362);
    }
    if(this.index===4){
      shot.setTint(0x545660);
      const mentor=this.add.image(310,745,'intro-mentor-bust',2).setDisplaySize(615,615).setOrigin(.5,1);
      const player=this.add.image(1300,745,'intro-player-bust',1).setDisplaySize(555,555).setFlipX(true).setOrigin(.5,1);
      this.card.add([mentor,player]);
    }
    const paper = this.add.graphics();
    paper.fillStyle(0x0a1419,.96).fillRoundedRect(60,591,1480,172,18);
    paper.fillStyle(0xd3ae71).fillRect(isMentor?110:1360,591,130,4);
    const speaker = localizedText(this,110,612,speakerName,{fontSize:'28px',color:'#efcb88',fontStyle:'bold'});
    const body = localizedText(this,110,661,wrapCjkText(this.cardCopy('Body'),36),{
      fontSize:'36px',color:'#fff4df',lineSpacing:9,
    });
    const cue = localizedText(this,1480,618,this.cardCopy('Kicker')+'    '+(this.index+1)+' / '+prologueCards.length,
      {fontSize:'20px',color:'#b2c3bd'}).setOrigin(1,0);
    
    this.card.add([paper,speaker,body,cue]);
    this.card.setAlpha(1).setY(0);
    if(!this.reducedMotion){
      this.card.setAlpha(0);
      this.tweens.add({targets:this.card,alpha:1,duration:240});

    }
    this.playCard();
  }

  private cardCopy(kind: 'Kicker' | 'Title' | 'Body'): string {
    return prologueCopy(kind, this.index);
  }

  private playCard(): void {
    if (this.transitioning || this.advancing || document.hidden) return;
    this.playback?.play(this.cardCopy('Body'), this.voiceEnabled, prologueCards[this.index].actor);
  }

  private createControls(): void {
    const simplified = getLocale() === 'zh-Hans';
    const controls = document.createElement('div');
    this.controls = controls;
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', '序幕控制');
    Object.assign(controls.style, {
      position: 'fixed', bottom: 'max(8px, env(safe-area-inset-bottom))', left: '50%',
      transform: 'translateX(-50%)', zIndex: '1000', display: 'flex', flexWrap: 'nowrap',
      justifyContent: 'center', gap: '6px', width: 'min(880px, 96vw)', maxWidth: '96vw',
    });
    const button = (label: string, action: () => void) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.textContent = label;
      Object.assign(element.style, {
        flex: '0 0 auto', minWidth: '84px', minHeight: '44px', padding: '5px 10px', font: '500 14px sans-serif', lineHeight: '18px',
        color: '#e7e0d3', background: '#14171b', border: '1px solid #756b5b', borderRadius: '3px',
        cursor: 'pointer', touchAction: 'manipulation',
      });
      element.addEventListener('click', action);
      controls.append(element);
      return element;
    };
    const supported = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
    const voiceLabel = () => simplified
      ? `系统语音：${this.voiceEnabled ? '开' : '关（点击开启）'}`
      : `系統語音：${this.voiceEnabled ? '開' : '關（點擊開啟）'}`;
    const voice = button(voiceLabel(), () => {
      if (this.transitioning) return;
      this.voiceEnabled = !this.voiceEnabled;
      setDialogueVoiceEnabled(this.voiceEnabled);
      updateVoiceStatus();
      voice.setAttribute('aria-pressed', String(this.voiceEnabled));
      // Invoke speak synchronously inside the gesture; do not wait for voiceschanged.
      this.playCard();
    });
    Object.assign(voice.style, { flex: '1 1 360px', minWidth: '0', overflowWrap: 'anywhere' });
    const updateVoiceStatus = () => {
      if (!supported) return;
      const cast = selectPrologueVoices(window.speechSynthesis.getVoices());
      const count = new Set(Object.values(cast)).size;
      const status = count > 1 ? (simplified ? '双声线' : '雙聲線')
        : count === 1 ? (simplified ? '单声线共用' : '單聲線共用')
          : (simplified ? '未检测到中文声音 · 字幕自动翻页' : '未偵測到中文聲音 · 字幕自動翻頁');
      voice.textContent = `${voiceLabel()} · ${status}`;
      voice.title = Object.entries(cast).map(([actor, selected]) =>
        `${actor === 'rong-jie' ? '蓉姐' : '你'}：${selected.name} (${selected.localService ? '本機 / local' : '線上 / remote'})`).join('\n');
    };
    updateVoiceStatus();
    window.speechSynthesis?.addEventListener('voiceschanged', updateVoiceStatus);
    voice.setAttribute('aria-pressed', String(this.voiceEnabled));
    if (!supported) {
      voice.disabled = true;
      voice.textContent = simplified ? '语音不可用 · 自动阅读' : '語音不可用 · 自動閱讀';
    }
    button(simplified ? '下一页' : '下一頁', () => this.advance());
    button(simplified ? '跳过序幕 · Esc' : '跳過序幕 · Esc', () => this.beginWorld());
    document.body.append(controls);

    const keydown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      this.beginWorld();
    };
    const visibility = () => {
      if (document.hidden) this.playback?.stop();
      else this.playCard();
    };
    const pagehide = () => this.playback?.stop();
    const pageshow = () => this.playCard();
    window.addEventListener('keydown', keydown);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', pagehide);
    window.addEventListener('pageshow', pageshow);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.transitioning = true;
      this.playback?.dispose();
      this.time.removeAllEvents();
      this.tweens.killAll();
      controls.remove();
      this.controls = undefined;
      window.removeEventListener('keydown', keydown);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', pagehide);
      window.removeEventListener('pageshow', pageshow);
      window.speechSynthesis?.removeEventListener('voiceschanged', updateVoiceStatus);
    });
  }

  private advance(): void {
    if (this.transitioning || this.advancing) return;
    this.playback?.stop();
    if (this.index === prologueCards.length - 1) {
      this.beginWorld();
      return;
    }
    this.advancing = true;
    this.tweens.killTweensOf(this.card);
    const showNextCard = () => {
      if (this.transitioning) return;
      this.index += 1;
      this.advancing = false;
      this.showCard();
    };
    // Keep the same transition guard and delay without depending on an animation.
    if (this.reducedMotion) this.time.delayedCall(220, showNextCard);
    else this.tweens.add({ targets: this.card, alpha: 0, y: -12, duration: 220, onComplete: showNextCard });
  }

  private beginWorld(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.playback?.dispose();
    this.time.removeAllEvents();
    this.tweens.killAll();
    if (this.controls) {
      this.controls.querySelectorAll('button').forEach(button => { button.disabled = true; });
    }
    if (this.reducedMotion) this.time.delayedCall(460, () => this.scene.start('world'));
    else {
      this.cameras.main.fade(460, 7, 16, 25, true);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('world'));
    }
  }
}
