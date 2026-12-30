export type TutorialStep = 'move' | 'observe' | 'exit';

export const sceneKeys = ['intro', 'tutorial', 'act-one', 'next-patch'] as const;

export const prologueAutoAdvanceMs = 4200;

export const prologueCards = [
  {"actor":"rong-jie","speaker":"蓉姐","kicker":"第一晚 · 雨還沒停","title":"CCAC，第一晚","body":"到了？雨還沒停，先進來吧。歡迎來見習，今晚跟我一起。"},
  {"actor":"player","speaker":"你","kicker":"門廊下","title":"筆帶了，證件還沒領","body":"好，筆我帶了。不過工作證還沒領，現在能進去嗎？"},
  {"actor":"rong-jie","speaker":"蓉姐","kicker":"一張工作證","title":"替你帶來了","body":"工作證我替你帶來了，先戴上。外套濕了就放這邊，裡面有地方坐。"},
  {"actor":"player","speaker":"你","kicker":"桌上的案卷","title":"十八天","body":"這份南灣項目的審批，只用了 18 天？怎麼這麼快？"},
  {"actor":"rong-jie","speaker":"蓉姐","kicker":"走廊那頭","title":"一起去問","body":"我也還不知道。把這份檔案帶上吧，我們去找林主任，問問當時的情況。"},
] as const;

export function allowsPointerNavigation(_: TutorialStep): boolean {
  return true;
}

export function canEnterActOne(_: TutorialStep): boolean {
  return true;
}
