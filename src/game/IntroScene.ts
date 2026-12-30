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
const PORTRAIT_SIZE = 512;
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
    const portraitX = isMentor ? 340 : 1260;
    const textX = isMentor ? 744 : 104;
    const direction = isMentor ? -1 : 1;
    // Every expression and shot uses the same complete 724px frame at one scale.
    const portrait = this.add.image(portraitX, 740, isMentor ? 'intro-mentor-bust' : 'intro-player-bust', this.index === 2 ? 1 : 0)
      .setDisplaySize(PORTRAIT_SIZE, PORTRAIT_SIZE).setOrigin(0.5, 1).setFlipX(!isMentor);
    const props = this.createProps(isMentor ? 1110 : 584, 260);
    const speakerName = item.actor === 'player' ? getPlayerName() : item.speaker;
    const kicker = localizedText(this, textX, 382, this.cardCopy('Kicker'), { fontSize: '18px', color: '#c4b49a', letterSpacing: 2 });
    const title = localizedText(this, textX, 418, this.cardCopy('Title'), {
      fontFamily: TITLE_FONT, fontSize: '42px', color: '#eee8dc', wordWrap: { width: 752 },
    });
    const speaker = localizedText(this, textX, 490, speakerName, { fontSize: '21px', color: '#d3bd96' });
    const dialogue = this.cardCopy('Body');
    const pause = dialogue.includes('。') ? '。' : '？';
    const body = localizedText(this, textX, 532, wrapCjkText(dialogue.replace(pause, `${pause}\n`).trim(), 22), {
      fontSize: '32px', color: '#eeeae2', wordWrap: { width: 752 }, lineSpacing: 10,
      shadow: { offsetX: 0, offsetY: 2, color: '#080b10', blur: 4, fill: true },
    });
    const progress = this.add.graphics();
    for (let i = 0; i < prologueCards.length; i++) {
      progress.fillStyle(i <= this.index ? 0xc8b18b : 0x4b4b4a);
      progress.fillRect(textX + i * 37, 717, 27, 2);
    }
    const cue = localizedText(this, textX + 752, 705, `${t('replay')}  ${this.index + 1}/${prologueCards.length}`, {
      fontSize: '16px', color: '#aaa69e', letterSpacing: 1,
    }).setOrigin(1, 0);
    this.card.add([props, portrait, kicker, title, speaker, body, progress, cue]);
    this.card.setY(0);
    if (this.reducedMotion) {
      this.card.setAlpha(1);
      props.setY(248).setAngle(isMentor ? -3 : 3);
    } else {
      this.card.setAlpha(0);
      portrait.setX(portraitX + direction * 24).setAlpha(0);
      this.tweens.add({ targets: this.card, alpha: 1, duration: 360, ease: 'Cubic.Out' });
      this.tweens.add({ targets: portrait, x: portraitX, alpha: 1, duration: 560, ease: 'Sine.Out' });
      this.tweens.add({ targets: props, y: 248, angle: isMentor ? -3 : 3, duration: 680, ease: 'Cubic.Out' });
    }
    this.playCard();
  }

  private createProps(x: number, y: number): Phaser.GameObjects.Container {
    const props = this.add.container(x, y).setAngle(this.index === 3 ? 7 : -7);
    const paper = this.add.graphics();
    paper.fillStyle(0x000000, 0.32);
    paper.fillRect(-179, -85, 370, 196);
    paper.fillStyle(0x95816a);
    paper.fillRect(-190, -104, 370, 196);
    paper.fillStyle(0xd2c7b0);
    paper.fillRect(-178, -100, 358, 190);
    paper.lineStyle(1, 0x5b5347, 0.23);
    for (let i = 0; i < 4; i++) paper.lineBetween(-148, 1 + i * 20, 130 - (i % 2) * 40, 1 + i * 20);
    props.add(paper);
    const labelStyle = { fontSize: '18px', color: '#544c40', letterSpacing: 2 };
    if (this.index < 2) {
      props.add(localizedText(this, -146, -74, t('prologueInvitation'), { ...labelStyle, fontSize: '27px', fontFamily: TITLE_FONT }));
      props.add(localizedText(this, -146, 58, 'CCAC', { ...labelStyle, fontFamily: 'Georgia, serif', fontSize: '16px' }));
      if (this.index === 1) {
        const pen = this.add.graphics();
        pen.fillStyle(0x111820);
        pen.fillRoundedRect(118, -83, 12, 154, 4);
        pen.fillStyle(0xbca77f);
        pen.fillRect(118, -59, 12, 5);
        pen.fillTriangle(118, 71, 130, 71, 124, 86);
        pen.lineStyle(2, 0xbca77f);
        pen.lineBetween(125, -80, 125, -28);
        props.add(pen);
      }
    } else if (this.index === 2) {
      const badge = this.add.graphics();
      badge.lineStyle(7, 0x343b3f);
      badge.beginPath().moveTo(-90, -106).lineTo(0, -50).lineTo(90, -106).strokePath();
      badge.fillStyle(0x212a30);
      badge.fillRoundedRect(-128, -54, 256, 150, 6);
      badge.fillStyle(0xe5ddca);
      badge.fillRoundedRect(-121, -47, 242, 136, 3);
      badge.fillStyle(0xa99773);
      badge.fillRect(-16, -46, 32, 5);
      props.add(badge);
      props.add(localizedText(this, -98, -30, t('prologueBadge'), labelStyle));
      props.add(localizedText(this, -98, 5, wrapCjkText(getPlayerName(), 8), { fontSize: '22px', color: '#292e31', wordWrap: { width: 196 } }));
      props.add(localizedText(this, 98, 64, t('prologueIntern'), { fontSize: '15px', color: '#625c50' }).setOrigin(1, 0));
    } else {
      props.add(localizedText(this, -146, -77, t('prologueFile'), { ...labelStyle, fontSize: '27px', fontFamily: TITLE_FONT }));
      props.add(localizedText(this, -146, -36, t('prologueApproval'), labelStyle));
      const stamp = this.add.container(74, 32).setAngle(-8);
      stamp.add(this.add.rectangle(0, 0, 150, 67).setStrokeStyle(2, 0x974f40, 0.8));
      stamp.add(localizedText(this, 0, 0, t('prologueDays'), { fontSize: '34px', color: '#914d3e', fontFamily: TITLE_FONT }).setOrigin(0.5));
      props.add(stamp);
    }
    return props;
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
          : (simplified ? '暂无中文语音 · 自动阅读' : '暫無中文語音 · 自動閱讀');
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
