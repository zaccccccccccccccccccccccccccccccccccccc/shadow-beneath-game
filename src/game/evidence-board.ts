export interface EvidenceCard {
  id: string;
  title: string;
  detail: string;
  requires: readonly string[];
}

export interface EvidenceLink {
  id: string;
  from: string;
  to: string;
  title: string;
  explanation: string;
}

export interface EvidenceBoardDefinition {
  chapter: number;
  title: string;
  cards: readonly EvidenceCard[];
  links: readonly EvidenceLink[];
}

export const EVIDENCE_BOARD_SAVE_KEY = 'under-shadow-evidence-board-v1';

/** Optional deductions record relationships without advancing the investigation. */
export const evidenceBoards: readonly EvidenceBoardDefinition[] = [
  {
    chapter: 1,
    title: '第一幕 · 看見',
    cards: [
      { id: 'act1-approval', title: '本次審批', detail: '南灣項目審批用時 18 天。', requires: ['clueBudget'] },
      { id: 'act1-comparison', title: '同類項目', detail: '同類項目通常約需 90 天，仍須核對比較條件。', requires: ['clueBudget'] },
      { id: 'act1-meeting', title: '線人會面說法', detail: '線人提供每週三海邊茶館會面的時間與地點。', requires: ['clueMeeting'] },
      { id: 'act1-register', title: '茶館訪客登記', detail: '多次週三晚間預訂與同一項目相關。', requires: ['clueRegister'] },
      { id: 'act1-accounts', title: '社團帳目副本', detail: '兩筆活動報銷的金額和日期不一致。', requires: ['clueAccounts'] },
      { id: 'act1-missing-page', title: '報銷附件缺頁', detail: '社團活動費的報銷附件少了一頁，須向經手人核實。', requires: ['clueMissingPage'] },
    ],
    links: [
      { id: 'act1-timing', from: 'act1-approval', to: 'act1-comparison', title: '審批時程差異', explanation: '18 天與約 90 天的差異是查核線索；須核對案件條件與流程，不能單憑快慢證明利益交換。' },
      { id: 'act1-meeting-record', from: 'act1-meeting', to: 'act1-register', title: '會面時點核對', explanation: '週三的說法可與預訂登記互相核對，形成會面線索；預訂不能證明實際到場者、談話內容或款項往來。' },
      { id: 'act1-attachment', from: 'act1-accounts', to: 'act1-missing-page', title: '帳目與附件補查', explanation: '帳目差異與附件缺頁提示補查原始單據；這是待核實線索，不能證明缺頁原因或有人侵佔款項。' },
    ],
  },
  {
    chapter: 2,
    title: '第二幕 · 帳本的空白頁',
    cards: [
      { id: 'act2-ledger', title: '三筆活動費', detail: '帳簿有三筆同日活動費，金額遞增，憑證編號空缺。', requires: ['ledger'] },
      { id: 'act2-supplies', title: '物資簽收記錄', detail: '簽收同學只收到一批物資，後兩筆報銷不是她經手。', requires: ['yongqi'] },
      { id: 'act2-meeting', title: '週三會面見聞', detail: '線人確認每週三有人在茶館會面。', requires: ['tea-house'] },
      { id: 'act2-witness-limit', title: '文件袋內容未明', detail: '線人沒有看過文件袋裡的內容。', requires: ['tea-house'] },
      { id: 'act2-missing-date', title: '帳簿與缺頁日期', detail: '帳簿異常日期與第一幕缺頁日期相同。', requires: ['ledger'] },
      { id: 'act2-register', title: '港口登記對照', detail: '港口登記的經手簽名與帳簿缺頁日期吻合，仍須審查。', requires: ['ledger', 'register'] },
    ],
    links: [
      { id: 'act2-supply-check', from: 'act2-ledger', to: 'act2-supplies', title: '報銷與簽收核對', explanation: '三筆活動費與一批簽收物資需要逐項對照；差異是補查其他經手人及憑證的線索，不能證明虛報或款項去向。' },
      { id: 'act2-observation', from: 'act2-meeting', to: 'act2-witness-limit', title: '親見與未知分開', explanation: '會面見聞可作追查接觸的線索，文件袋內容則未確認；看見會面不能證明袋內有款項或存在利益交換。' },
      { id: 'act2-date-check', from: 'act2-missing-date', to: 'act2-register', title: '登記與缺頁日期核對', explanation: '登記與缺頁日期的對應是可追查的線索；仍須核實原件及經手情況，不能單憑簽名或日期認定責任。' },
    ],
  },
  {
    chapter: 3,
    title: '第三幕 · 禮包裡的名字',
    cards: [
      { id: 'act3-source', title: '禮包來源訊息', detail: '地產商說柏熹送來廠商禮包，並留下加快審批的請求。', requires: ['developer'] },
      { id: 'act3-recipient', title: '收件流轉記錄', detail: '禮包原定送往審批經手人住處，後改填家屬名字。', requires: ['hill-guard'] },
      { id: 'act3-value', title: '發票與價值', detail: '已保存發票及廠商說明，確認禮包有價值。', requires: ['supervisor'] },
      { id: 'act3-timing', title: '送禮與補件時點', detail: '禮包送出時間緊接補件通知，須連同原始訊息核對。', requires: ['developer', 'supervisor'] },
      { id: 'act3-refusal', title: '拒收與保全', detail: '禮包已登記拒收，相關訊息及材料保全並交主管核實。', requires: ['mentor'] },
      { id: 'act3-procedure', title: '維持審批標準', detail: '案件照同一標準辦理，不因人情放寬，也不因拒禮拖延。', requires: ['mentor'] },
    ],
    links: [
      { id: 'act3-trace', from: 'act3-source', to: 'act3-recipient', title: '來源與收件關聯', explanation: '來源訊息與收件變更提供追查流轉的線索；改填家屬不能證明實際受益人或職務交換，須核實身份與目的。' },
      { id: 'act3-context', from: 'act3-value', to: 'act3-timing', title: '價值與審批時點', explanation: '價值及相近時點是核對送禮目的的線索；仍須查身份、職責與完整往來，不能直接證明職務交換。' },
      { id: 'act3-boundary', from: 'act3-refusal', to: 'act3-procedure', title: '拒收與照章辦理', explanation: '拒收保全線索與維持審批標準應並行；這些處理記錄不能證明送禮者的目的，相關關聯仍須核實。' },
    ],
  },
  {
    chapter: 4,
    title: '第四幕 · 朋友價',
    cards: [
      { id: 'act4-quotation', title: '朋友價報價', detail: '已保全報價及另行結算差額的附件，封面價格須連同項目核對。', requires: ['act4-quotation'] },
      { id: 'act4-contract', title: '合同與差額依據', detail: '已核對正式合同，另結差額的依據與授權仍待補查。', requires: ['act4-contract'] },
      { id: 'act4-volume', title: '量測與請款材料', detail: '量測表、照片及請款資料須按項目、日期與簽認來源覆核。', requires: ['act4-volume'] },
      { id: 'act4-payment', title: '付款要求與台帳', detail: '已對照請款與付款台帳，另行收款要求和實際付款狀態須分查。', requires: ['act4-payment'] },
      { id: 'act4-sources', title: '四類材料來源', detail: '報價、合同、工程量及付款材料按來源整理。', requires: ['act4-review'] },
      { id: 'act4-review', title: '差額補查與處理', detail: '差額成因及實際受益仍須查明，處理建議交有權人員決定。', requires: ['act4-volume', 'act4-payment', 'act4-review'] },
    ],
    links: [
      { id: 'act4-terms', from: 'act4-quotation', to: 'act4-contract', title: '報價與合同對照', explanation: '另結差額須核對合同及書面變更，文件差異是補查線索；不能因低價或現存登記未見確認就證明合同虛假。' },
      { id: 'act4-claim-check', from: 'act4-volume', to: 'act4-payment', title: '工程量與付款核對', explanation: '工程量材料有助查核請款依據，並須追查付款狀態；現存差異是查核線索，不能證明虛報或另行款項已付。' },
      { id: 'act4-review-scope', from: 'act4-sources', to: 'act4-review', title: '來源索引與補查清單', explanation: '每項差額線索都須連回材料來源，並保留有利解釋；補查清單不能代替責任證據，熟人關係也不能決定結論。' },
    ],
  },
  {
    chapter: 5,
    title: '第五幕 · 實習費',
    cards: [
      { id: 'act5-recruitment', title: '私人招聘承諾', detail: '阿晴親收的實習費承諾與正式招聘資料須分開核對。', requires: ['act5-recruitment'] },
      { id: 'act5-dock-witness', title: '碼頭旁會面見聞', detail: '店內登記與老闆見聞可協助核對會面，不能確認交易內容。', requires: ['act5-dock-witness'] },
      { id: 'act5-chats', title: '完整聊天與轉發', detail: '完整對話與轉發來源已分開核對，帳號身份仍待查。', requires: ['act5-chats'] },
      { id: 'act5-payment', title: '學生付款材料', detail: '已保存學生提供的付款材料，可見欄位、收款身份及後續流向須核實。', requires: ['act5-payment'] },
      { id: 'act5-authority', title: '招錄角色與權限', detail: '招聘方書面答覆已留存，私人收費承諾須再核對身份與授權。', requires: ['act5-authority'] },
      { id: 'act5-handover', title: '學生線索交接', detail: '身份、付款流向及權限的缺口列入交接，多人轉述須辨別是否同源。', requires: ['act5-payment', 'act5-authority', 'act5-handover'] },
    ],
    links: [
      { id: 'act5-promise-source', from: 'act5-recruitment', to: 'act5-chats', title: '承諾與訊息來源', explanation: '私人承諾須回到完整對話及來源核對；轉發是待查線索，重複轉發不能增加獨立證據，也不能證明承諾真實。' },
      { id: 'act5-meeting-payment', from: 'act5-dock-witness', to: 'act5-payment', title: '會面與付款分查', explanation: '會面見聞與付款材料須各自核實，才能追查關聯線索；訂位或等候不能證明交款，付款亦不能直接證明最終受益人。' },
      { id: 'act5-authority-check', from: 'act5-authority', to: 'act5-handover', title: '權限與交接缺口', explanation: '將收費承諾連回實際職責及授權，是後續查核線索；現有名單未見安排不能證明詐騙，身份與流向仍須追查。' },
    ],
  },
  {
    chapter: 6,
    title: '第六幕 · 沉默的申請',
    cards: [
      { id: 'act6-intake', title: '收件查核起點', detail: '已核對陳伯的收件材料，適用計時起點及卷外通知仍須查明。', requires: ['act6-intake'] },
      { id: 'act6-routing', title: '檔案流轉缺口', detail: '檔案副本的流轉關聯仍有缺口，須補查原始往來。', requires: ['act6-routing'] },
      { id: 'act6-deadline', title: '同類時程比較', detail: '申請類型、補件狀態及計時起點須一致，不能直接採用最快個案。', requires: ['act6-deadline'] },
      { id: 'act6-followup', title: '催辦與部門答覆', detail: '催辦、送達及回覆分欄整理，未明節點列作跟進。', requires: ['act6-followup'] },
      { id: 'act6-accountability', title: '進度與責任界線', detail: '可核實進度與待補事項分列，程序改善及個人責任各須依據。', requires: ['act6-accountability'] },
      { id: 'act6-network-review', title: '六幕關係網覆核', detail: '六幕時間與關係線按來源覆核，未查明的身份、目的及權限保留待查。', requires: ['act6-accountability', 'act6-network-review'] },
    ],
    links: [
      { id: 'act6-time-basis', from: 'act6-intake', to: 'act6-deadline', title: '收件與計時口徑', explanation: '收件資料是核對流程與時限的起點線索；須查補件及適用程序，不能用最快個案或等待天數證明故意拖延。' },
      { id: 'act6-route-followup', from: 'act6-routing', to: 'act6-followup', title: '流轉與催辦追查', explanation: '流轉缺口與催辦記錄可定位下一步查詢線索；缺簽收或回覆不明不能證明誰失責，須補查送達、職責及原因。' },
      { id: 'act6-evidence-limits', from: 'act6-accountability', to: 'act6-network-review', title: '程序說明與關係覆核', explanation: '六幕線索均須交代來源、缺口及有利材料；關係網不能代替責任證據，共同出現或沒有金錢往來都不能決定責任。' },
    ],
  },
];

export function attemptEvidenceLink(
  board: EvidenceBoardDefinition,
  from: string,
  to: string,
  acquired: readonly string[],
  solved: readonly string[],
): { status: 'locked' | 'duplicate' | 'incorrect' | 'correct'; message: string; solved: string[] } {
  const fromCard = board.cards.find(card => card.id === from);
  const toCard = board.cards.find(card => card.id === to);
  if (!fromCard || !toCard) {
    return { status: 'incorrect', message: '請選擇本幕兩張不同的線索卡。', solved: [...solved] };
  }
  // Check both cards before looking up a relationship or revealing its explanation.
  if (![fromCard, toCard].every(card => card.requires.every(id => acquired.includes(id)))) {
    return { status: 'locked', message: '所選卡片尚未全部解鎖，請先完成相關調查。', solved: [...solved] };
  }
  const link = from !== to ? board.links.find(candidate =>
    (candidate.from === from && candidate.to === to) || (candidate.from === to && candidate.to === from),
  ) : undefined;
  if (!link) {
    return { status: 'incorrect', message: '目前材料未支持這條關聯，請再核對來源。', solved: [...solved] };
  }
  if (solved.includes(link.id)) {
    return { status: 'duplicate', message: '這條關聯已記錄。', solved: [...solved] };
  }
  return { status: 'correct', message: link.explanation, solved: [...solved, link.id] };
}

/** Read one chapter from the entire decoded save map, keeping only known links. */
export function restoreEvidenceBoardProgress(raw: unknown, board: EvidenceBoardDefinition): string[] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !Object.prototype.hasOwnProperty.call(raw, board.chapter)) {
    return [];
  }
  const saved = (raw as Record<string, unknown>)[board.chapter];
  if (!Array.isArray(saved)) return [];
  const valid = new Set(board.links.map(link => link.id));
  return [...new Set(saved.filter((id): id is string => typeof id === 'string' && valid.has(id)))];
}
