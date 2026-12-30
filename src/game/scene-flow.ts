export type TutorialStep = 'move' | 'observe' | 'exit';

export const sceneKeys = ['intro', 'tutorial', 'act-one', 'next-patch'] as const;

export const prologueAutoAdvanceMs = 4200;

export const prologueCards = [
  {"actor":"rong-jie","speaker":"蓉姐","kicker":"第一晚 · 雨還沒停","title":"CCAC，第一晚","body":"你就是今晚的見習生？快進來。再晚一分鐘，我就得去雨裡撈你了。"},
  {"actor":"player","speaker":"你","kicker":"門廊下","title":"筆帶了，證件還沒領","body":"我帶了兩支筆。門衛說，還差一張證。"},
  {"actor":"rong-jie","speaker":"蓉姐","kicker":"一張工作證","title":"替你帶來了","body":"在我這兒。先別急著寫，看看這兩個日期。"},
  {"actor":"player","speaker":"你","kicker":"桌上的案卷","title":"十八天","body":"南灣項目從申請到審批只用了 18 天。那為甚麼收件那天，批文就有編號了？"},
  {"actor":"rong-jie","speaker":"蓉姐","kicker":"走廊那頭","title":"一起去問","body":"我也不知道。去問林主任吧，先讓他自己說說那天的事。"},
] as const;

export function allowsPointerNavigation(_: TutorialStep): boolean {
  return true;
}

export function canEnterActOne(_: TutorialStep): boolean {
  return true;
}
