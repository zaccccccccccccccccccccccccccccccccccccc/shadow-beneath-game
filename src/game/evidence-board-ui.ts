import {cue} from './ui-cues';
import '../evidence-board.css';
import {
  evidenceBoards,
  EVIDENCE_BOARD_SAVE_KEY,
  attemptEvidenceLink,
  restoreEvidenceBoardProgress,
  type EvidenceCard,
  type EvidenceBoardDefinition,
} from './evidence-board';

export interface EvidenceBoardOptions {
  chapter: number;
  acquired: readonly string[];
  onClose: () => void;
  availableChapters?: readonly number[];
  onSelectChapter?: (chapter: number) => void;
}

export interface EvidenceBoardHandle {
  destroy(): void;
}

type SavedProgress = Record<string, string[]>;
type FeedbackKind = 'idle' | 'selected' | 'locked' | 'duplicate' | 'incorrect' | 'correct';

const SVG_NS = 'http://www.w3.org/2000/svg';
let activeBoard: EvidenceBoardHandle | undefined;

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const result = document.createElement(tag);
  result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
}

function icon(kind: 'close' | 'file' | 'lock' | 'link' | 'check' | 'quote' | 'search'): SVGSVGElement {
  const paths = {
    close: 'M6 6l12 12M18 6L6 18',
    file: 'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6',
    lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
    link: 'M10 14l4-4M9 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0M15 8l1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0',
    check: 'M5 12l4 4L19 6',
    quote: 'M4 6h6v7H5c0 3 1 4 3 5M14 6h6v7h-5c0 3 1 4 3 5',
    search: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15 15l6 6',
  };
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '24');
  svg.setAttribute('height', '24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.6');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', paths[kind]);
  svg.append(path);
  return svg;
}

/** Keep the save limited to known chapters and valid relationship IDs. */
function normalizeSave(raw: unknown): SavedProgress {
  const saved: SavedProgress = {};
  for (const definition of evidenceBoards) {
    const ids = restoreEvidenceBoardProgress(raw, definition);
    if (ids.length) saved[String(definition.chapter)] = ids;
  }
  return saved;
}

/** A self-contained DOM dialog. The caller owns pausing/resuming the game. */
export function openEvidenceBoard(options: EvidenceBoardOptions): EvidenceBoardHandle {
  const definition = evidenceBoards.find(item => item.chapter === options.chapter);
  if (!definition) throw new RangeError(`No evidence board for chapter ${options.chapter}`);
  const board: EvidenceBoardDefinition = definition;
  activeBoard?.destroy();

  const priorFocus = document.activeElement;
  const acquired = new Set(options.acquired);
  const acquiredIds = [...acquired];
  const events = new AbortController();
  let destroyed = false;
  let selected: string | undefined;
  let inspected: string | undefined;
  let frame = 0;
  let observer: ResizeObserver | undefined;
  let saved: SavedProgress = {};
  let storageWarning = '';

  try {
    const raw: unknown = JSON.parse(localStorage.getItem(EVIDENCE_BOARD_SAVE_KEY) ?? '{}');
    saved = normalizeSave(raw);
  } catch {
    storageWarning = '無法讀取本機推理紀錄。本次仍可推理，但進度可能無法保留。';
  }
  let solved = restoreEvidenceBoardProgress(saved, board);

  const overlay = node('div', 'eb-overlay');
  overlay.id = 'evidence-board-overlay';
  overlay.dataset.chapter = String(board.chapter);
  overlay.lang = 'zh-Hant';
  overlay.tabIndex = -1;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'evidence-board-title');
  overlay.setAttribute('aria-describedby', 'evidence-board-instructions');

  const shell = node('div', 'eb-shell');
  const header = node('header', 'eb-header');
  const heading = node('div', 'eb-heading');
  const kicker = node('p', 'eb-kicker', '陰影之下 · 調查檔案');
  const title = node('h2', 'eb-title', '證據推理板');
  title.id = 'evidence-board-title';
  heading.append(kicker, title);
  const caseLabel = node('div', 'eb-case-label');
  caseLabel.append(node('span', 'eb-case-number', `第${['', '一', '二', '三', '四', '五', '六'][board.chapter] ?? board.chapter}幕`), node('span', 'eb-case-title', board.title.replace(/^第[一二三四五六0-9]+幕\s*[·．:：-]?\s*/, '')));
  const close = node('button', 'eb-close');
  close.type = 'button';
  close.setAttribute('aria-label', '關閉推理板');
  close.append(icon('close'), node('span', 'eb-close-label', '關閉'));
  header.append(heading, caseLabel, close);
  if (options.availableChapters && options.availableChapters.length > 1 && options.onSelectChapter) {
    const navigation=node('nav','eb-chapters');
    navigation.setAttribute('aria-label','回顧調查檔案');
    for(const chapter of options.availableChapters){
      const tab=node('button','eb-chapter-tab',`第${['','一','二','三','四','五','六'][chapter]}幕`);
      tab.type='button';tab.setAttribute('aria-current',String(chapter===board.chapter));
      tab.addEventListener('click',event=>{event.stopImmediatePropagation();options.onSelectChapter?.(chapter);},{signal:events.signal});
      navigation.append(tab);
    }
    header.append(navigation);
  }

  const intro = node('div', 'eb-intro');
  const instructions = node('p', 'eb-instructions', '點選兩張已取得的證據，試著找出它們的關聯。');
  instructions.id = 'evidence-board-instructions';
  const progress = node('div', 'eb-progress');
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-label', '已確認的證據關聯');
  progress.setAttribute('aria-valuemin', '0');
  progress.setAttribute('aria-valuemax', String(board.links.length));
  const progressText = node('span', 'eb-progress-text');
  const progressBars = node('span', 'eb-progress-bars');
  progressBars.setAttribute('aria-hidden', 'true');
  for (const _ of board.links) progressBars.append(node('span', 'eb-progress-bar'));
  progress.append(progressText, progressBars);
  intro.append(instructions, progress);

  const workspace = node('div', 'eb-workspace');
  const evidence = node('section', 'eb-evidence');
  evidence.setAttribute('aria-label', '證據卡片與連線');
  const toolbar = node('div', 'eb-board-toolbar');
  const collectedCount = node('span', 'eb-collected');
  const legend = node('span', 'eb-legend', '紅線 · 已確認關聯');
  toolbar.append(collectedCount, legend);
  const pinboard = node('div', 'eb-pinboard');
  const strings = document.createElementNS(SVG_NS, 'svg');
  strings.classList.add('eb-strings');
  strings.setAttribute('aria-hidden', 'true');
  strings.setAttribute('focusable', 'false');
  strings.setAttribute('preserveAspectRatio', 'none');
  const grid = node('div', 'eb-card-grid');
  const cardViews = new Map<string, { button: HTMLButtonElement; pin: HTMLElement; state: HTMLElement }>();

  const isAvailable = (card: EvidenceCard): boolean => card.requires.every(id => acquired.has(id));
  const missingCount = (card: EvidenceCard): number => card.requires.filter(id => !acquired.has(id)).length;
  const cardTitle = (id: string): string => board.cards.find(card => card.id === id)?.title ?? '證據';

  for (const [index, card] of board.cards.entries()) {
    const available = isAvailable(card);
    const button = node('button', 'eb-card');
    button.type = 'button';
    button.dataset.cardId = card.id;
    button.dataset.locked = String(!available);
    button.style.setProperty('--eb-card-tilt', `${[-1.4, 1.1, -0.8, 0.9, -1.1, 1.3][index % 6]}deg`);
    button.setAttribute('aria-pressed', 'false');
    const pin = node('span', 'eb-pin');
    pin.setAttribute('aria-hidden', 'true');
    const serial = node('span', 'eb-card-serial', `證物 ${String(index + 1).padStart(2, '0')}`);
    const mark = node('span', 'eb-card-mark');
    mark.append(icon(available ? (['file', 'quote', 'search'] as const)[index % 3] : 'lock'));
    const cardHeading = node('span', 'eb-card-title', card.title);
    const state = node('span', 'eb-card-state');
    const hint = node('span', 'eb-card-hint', available ? '點選閱讀 · 串連線索' : `尚缺 ${missingCount(card)} 項調查線索`);
    button.append(pin, serial, mark, cardHeading, state, hint);
    button.addEventListener('click', () => {cue('page'); chooseCard(card);}, { signal: events.signal });
    grid.append(button);
    cardViews.set(card.id, { button, pin, state });
  }
  pinboard.append(strings, grid);
  const selectionBar = node('div', 'eb-selection-bar');
  const selectionText = node('p', 'eb-selection-text');
  const reset = node('button', 'eb-reset-selection', '清除選取');
  reset.id = 'evidence-board-reset-selection';
  reset.dataset.action = 'reset-selection';
  reset.type = 'button';
  reset.addEventListener('click', () => {
    selected = undefined;
    updateCards();
    feedback('idle', '已清除選取。從任一張已取得的證據重新開始。');
  }, { signal: events.signal });
  selectionBar.append(selectionText, reset);
  evidence.append(toolbar, pinboard, selectionBar);

  const notebook = node('aside', 'eb-notebook');
  notebook.setAttribute('aria-label', '證據詳情與推理紀錄');
  const notebookTab = node('p', 'eb-notebook-tab', '調查手札');
  const detail = node('section', 'eb-detail');
  detail.tabIndex = -1;
  detail.setAttribute('aria-labelledby', 'evidence-board-detail-title');
  const detailLabel = node('p', 'eb-section-label', '證據詳情');
  const detailTitle = node('h3', 'eb-detail-title', '從一張證據開始');
  detailTitle.id = 'evidence-board-detail-title';
  const detailBody = node('p', 'eb-detail-body', '點選卡片查看內容，再選另一張證據驗證推想。尚未取得的證據會保持封存。');
  const returnToCards = node('button', 'eb-return-to-cards', '返回證據卡片 ↑');
  returnToCards.type = 'button';
  returnToCards.addEventListener('click', () => {
    const target = (inspected ? cardViews.get(inspected)?.button : undefined) ?? cardViews.values().next().value?.button;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, { signal: events.signal });
  detail.append(detailLabel, detailTitle, detailBody, returnToCards);

  const feedbackBox = node('div', 'eb-feedback');
  feedbackBox.dataset.kind = 'idle';
  const feedbackCopy = node('div', 'eb-feedback-copy');
  feedbackCopy.setAttribute('role', 'status');
  feedbackCopy.setAttribute('aria-live', 'polite');
  feedbackCopy.setAttribute('aria-atomic', 'true');
  const feedbackLabel = node('strong', 'eb-feedback-label', '等待你的推理');
  const feedbackText = node('p', 'eb-feedback-text', '不必猜測全部線索；每次只需驗證一組關聯。');
  feedbackCopy.append(feedbackLabel, feedbackText);
  const feedbackActions = node('div', 'eb-feedback-actions');
  const viewDetail = node('button', 'eb-view-detail', '查看詳情 ↓');
  viewDetail.type = 'button';
  viewDetail.hidden = true;
  viewDetail.setAttribute('aria-controls', 'evidence-board-detail-title');
  viewDetail.addEventListener('click', () => {
    detail.focus({ preventScroll: true });
    detail.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, { signal: events.signal });
  // Keep feedback and selection controls visible while the evidence wall scrolls.
  feedbackActions.append(viewDetail, reset);
  feedbackBox.append(feedbackCopy, feedbackActions);
  const relationships = node('section', 'eb-relationships');
  const relationshipsTitle = node('h3', 'eb-section-label', '已確認關聯');
  const relationshipList = node('ol', 'eb-relationship-list');
  relationships.append(relationshipsTitle, relationshipList);
  const completion = node('p', 'eb-completion', '本幕推理完成 · 所有線索已串連');
  completion.hidden = true;
  notebook.append(notebookTab, detail, relationships, completion);
  workspace.append(evidence, notebook);

  const footer = node('footer', 'eb-footer');
  const keyboardHint = node('p', 'eb-keyboard-hint', 'Tab 切換 · Enter／空白鍵選取 · Esc 關閉');
  const saveStatus = node('p', 'eb-save-status');
  saveStatus.setAttribute('role', 'status');
  saveStatus.setAttribute('aria-live', 'polite');
  footer.append(keyboardHint, saveStatus);
  shell.append(header, intro, feedbackBox, workspace, footer);
  overlay.append(shell);

  function feedback(kind: FeedbackKind, message: string): void {
    feedbackBox.dataset.kind = kind;
    feedbackLabel.textContent = {
      idle: '等待你的推理', selected: '已釘選第一張證據', locked: '這張證據尚未取得',
      duplicate: '這組關聯已經確認', incorrect: '還需要另一種解讀', correct: '關聯成立',
    }[kind];
    feedbackText.textContent = message;
  }

  function inspect(card: EvidenceCard): void {
    inspected = card.id;
    viewDetail.hidden = false;
    const available = isAvailable(card);
    const index = board.cards.indexOf(card) + 1;
    detail.dataset.locked = String(!available);
    detailLabel.textContent = `證據詳情 · ${String(index).padStart(2, '0')}${available ? '' : ' · 尚未取得'}`;
    detailTitle.textContent = card.title;
    // Never put an unacquired card's detail in the DOM, including ARIA attributes.
    detailBody.textContent = available ? card.detail : `這份證據仍在封存中，尚缺 ${missingCount(card)} 項所需線索。請返回場景，繼續調查「${card.title}」的相關人物或物件，再回到推理板。`;
  }

  function chooseCard(card: EvidenceCard): void {
    inspect(card);
    if (!isAvailable(card)) {
      feedback('locked', `尚缺 ${missingCount(card)} 項線索。請先在場景中取得「${card.title}」的相關證據。${selected ? '原先選取的證據已為你保留。' : ''}`);
      return;
    }
    if (selected === card.id) {
      selected = undefined;
      feedback('idle', '已放下這張證據。可以重新選擇一組線索。');
    } else if (selected === undefined) {
      selected = card.id;
      feedback('selected', `「${card.title}」已選取。再點選另一張已取得的證據，驗證它們的關聯。`);
    } else {
      const result = attemptEvidenceLink(board, selected, card.id, acquiredIds, solved);
      selected = undefined;
      solved = restoreEvidenceBoardProgress({ [board.chapter]: result.solved }, board);
      if (result.status === 'correct') { persist(); cue('stamp'); }
      feedback(result.status, result.message + (result.status === 'correct' && solved.length === board.links.length ? ' 本幕的所有關聯都已確認。' : ''));
      updateProgress();
    }
    updateCards();
  }

  function updateCards(): void {
    for (const card of board.cards) {
      const view = cardViews.get(card.id)!;
      const linked = board.links.some(link => solved.includes(link.id) && (link.from === card.id || link.to === card.id));
      const isSelected = selected === card.id;
      view.button.dataset.selected = String(isSelected);
      view.button.dataset.linked = String(linked);
      view.button.setAttribute('aria-pressed', String(isSelected));
      view.state.textContent = !isAvailable(card) ? '尚待取證' : isSelected ? '已選取 · 等待配對' : linked ? '已確認關聯' : '已取得';
      view.button.setAttribute('aria-label', `${card.title}，${view.state.textContent}${isAvailable(card) ? '。選取以查看詳情並連線' : `，尚缺 ${missingCount(card)} 項線索。查看取得提示`}`);
    }
    collectedCount.textContent = `線索牆 · 已取得 ${board.cards.filter(isAvailable).length} / ${board.cards.length}`;
    selectionText.textContent = selected ? `已選取「${cardTitle(selected)}」· 請再選一張證據` : '先選一張證據，再選另一張串連。';
    reset.disabled = selected === undefined;
    scheduleStrings();
  }

  function updateSaveStatus(): void {
    saveStatus.dataset.warning = String(Boolean(storageWarning));
    saveStatus.textContent = storageWarning || '進度自動儲存於此裝置';
  }

  function persist(): void {
    // Merge a fresh snapshot so another chapter's saved links are preserved.
    let latest = saved;
    let readFailed = false;
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(EVIDENCE_BOARD_SAVE_KEY) ?? '{}');
      latest = normalizeSave(raw);
    } catch {
      // A malformed/unreadable snapshot must not discard this session's links.
      readFailed = true;
    }
    solved = restoreEvidenceBoardProgress({ [board.chapter]: [...(latest[String(board.chapter)] ?? []), ...solved] }, board);
    saved = { ...latest, [board.chapter]: [...solved] };
    try {
      localStorage.setItem(EVIDENCE_BOARD_SAVE_KEY, JSON.stringify(saved));
      storageWarning = readFailed ? '部分先前紀錄無法讀取，已儲存本次可恢復的推理進度。' : '';
    } catch {
      storageWarning = '無法儲存至此裝置。你仍可繼續推理，但關閉後可能失去本次進度。';
    }
    updateSaveStatus();
  }

  function updateProgress(): void {
    progressText.textContent = `已確認關聯 ${solved.length} / ${board.links.length}`;
    progress.setAttribute('aria-valuenow', String(solved.length));
    progress.setAttribute('aria-valuetext', `${solved.length} 組已確認，共 ${board.links.length} 組關聯`);
    Array.from(progressBars.children).forEach((bar, index) => { (bar as HTMLElement).dataset.complete = String(index < solved.length); });
    relationshipList.replaceChildren();
    for (const [index, link] of board.links.entries()) {
      const confirmed = solved.includes(link.id);
      const row = node('li', 'eb-relationship');
      row.dataset.solved = String(confirmed);
      const number = node('span', 'eb-relationship-number', confirmed ? '✓' : String(index + 1).padStart(2, '0'));
      number.setAttribute('aria-hidden', 'true');
      const copy = node('div', 'eb-relationship-copy');
      copy.append(node('strong', 'eb-relationship-title', confirmed ? link.title : `關聯 ${String(index + 1).padStart(2, '0')} · 等待串連`));
      if (confirmed) copy.append(node('p', 'eb-relationship-pair', `${cardTitle(link.from)} ↔ ${cardTitle(link.to)}`), node('p', 'eb-relationship-explanation', link.explanation));
      row.append(number, copy);
      relationshipList.append(row);
    }
    completion.hidden = solved.length !== board.links.length;
    scheduleStrings();
  }

  function drawStrings(): void {
    frame = 0;
    if (destroyed) return;
    const bounds = pinboard.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    strings.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
    strings.replaceChildren();
    for (const [index, link] of board.links.entries()) {
      if (!solved.includes(link.id)) continue;
      const from = cardViews.get(link.from)?.pin.getBoundingClientRect();
      const to = cardViews.get(link.to)?.pin.getBoundingClientRect();
      if (!from || !to) continue;
      const x1 = from.left + from.width / 2 - bounds.left;
      const y1 = from.top + from.height / 2 - bounds.top;
      const x2 = to.left + to.width / 2 - bounds.left;
      const y2 = to.top + to.height / 2 - bounds.top;
      const sameRow = Math.abs(y2 - y1) < 40;
      const bend = index % 2 === 0 ? 1 : -1;
      const cx = (x1 + x2) / 2 + (sameRow ? 0 : bend * 48);
      const cy = sameRow ? Math.min(y1, y2) - 64 : (y1 + y2) / 2 - 24;
      const d = `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
      const group = document.createElementNS(SVG_NS, 'g');
      group.dataset.linkId = link.id;
      for (const className of ['eb-thread-shadow', 'eb-thread', 'eb-thread-glint']) {
        const path = document.createElementNS(SVG_NS, 'path');
        path.classList.add(className);
        path.setAttribute('d', d);
        path.setAttribute('vector-effect', 'non-scaling-stroke');
        group.append(path);
      }
      strings.append(group);
    }
  }

  function scheduleStrings(): void {
    if (!destroyed && !frame) frame = requestAnimationFrame(drawStrings);
  }

  function focusableButtons(): HTMLButtonElement[] {
    return Array.from(overlay.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')).filter(button => button.getClientRects().length > 0);
  }

  function onKeyDown(event: KeyboardEvent): void {
    // Phaser listens globally; stop even keys that have no meaning to this UI.
    event.stopImmediatePropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      requestClose();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      const buttons = focusableButtons();
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = index < 0 ? (event.shiftKey ? buttons.length - 1 : 0) : (index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
      (buttons[next] ?? overlay).focus();
    } else if ((event.key === 'Enter' || event.key === ' ') && document.activeElement instanceof HTMLButtonElement && overlay.contains(document.activeElement)) {
      // Explicit activation keeps keyboard use independent of canvas key handlers.
      event.preventDefault();
      if (!event.repeat && !document.activeElement.disabled) document.activeElement.click();
    }
  }

  function onKeyUp(event: KeyboardEvent): void {
    event.stopImmediatePropagation();
    if (event.key === 'Enter' || event.key === ' ') event.preventDefault();
  }

  function keepFocus(event: FocusEvent): void {
    if (!(event.target instanceof Node) || !overlay.contains(event.target)) overlay.focus({ preventScroll: true });
  }

  function isolate(event: Event): void {
    event.stopImmediatePropagation();
  }

  function guardOutsidePointer(event: Event): void {
    if (!(event.target instanceof Node) || !overlay.contains(event.target)) {
      if (event.cancelable) event.preventDefault();
      event.stopImmediatePropagation();
    }
  }

  function requestClose(): void {
    if (destroyed) return;
    handle.destroy();
    options.onClose();
  }

  close.addEventListener('click', event => {
    // The boundary listeners are removed by destroy(), so stop this click first.
    event.stopImmediatePropagation();
    requestClose();
  }, { signal: events.signal });

  const pointerEvents = [
    'pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'pointerover', 'pointerout',
    'pointerenter', 'pointerleave', 'gotpointercapture', 'lostpointercapture',
    'mousedown', 'mouseup', 'mousemove', 'mouseover', 'mouseout', 'mouseenter', 'mouseleave',
    'touchstart', 'touchmove', 'touchend', 'touchcancel', 'click', 'dblclick', 'auxclick', 'contextmenu', 'wheel',
  ];
  for (const type of pointerEvents) {
    overlay.addEventListener(type, isolate, { signal: events.signal, passive: true });
    window.addEventListener(type, guardOutsidePointer, { signal: events.signal, capture: true, passive: false });
  }
  window.addEventListener('keydown', onKeyDown, { capture: true, signal: events.signal });
  window.addEventListener('keyup', onKeyUp, { capture: true, signal: events.signal });
  window.addEventListener('keypress', isolate, { capture: true, signal: events.signal });
  document.addEventListener('focusin', keepFocus, { capture: true, signal: events.signal });
  window.addEventListener('resize', scheduleStrings, { signal: events.signal });

  const background = Array.from(document.body.children)
    .filter((item): item is HTMLElement => item instanceof HTMLElement)
    .map(item => ({ element: item, inert: item.inert }));
  document.body.append(overlay);
  for (const item of background) item.element.inert = true;

  const handle: EvidenceBoardHandle = {
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      events.abort();
      observer?.disconnect();
      cancelAnimationFrame(frame);
      overlay.remove();
      for (const item of background) item.element.inert = item.inert;
      if (activeBoard === handle) activeBoard = undefined;
      if (priorFocus instanceof HTMLElement && priorFocus.isConnected) priorFocus.focus({ preventScroll: true });
    },
  };
  activeBoard = handle;
  updateCards();
  updateProgress();
  updateSaveStatus();
  if (solved.length) feedback('idle', `已恢復 ${solved.length} 組已確認的關聯。${solved.length === board.links.length ? '本幕推理已完成，可隨時重讀證據。' : '繼續尋找其餘證據之間的連結。'}`);
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(scheduleStrings);
    observer.observe(pinboard);
    for (const view of cardViews.values()) observer.observe(view.button);
  }
  void document.fonts?.ready.then(() => scheduleStrings());
  overlay.focus({ preventScroll: true });
  return handle;
}
