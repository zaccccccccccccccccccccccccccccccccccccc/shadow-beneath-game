import type { CopyKey } from './localization';
import type { WorldRect } from './world-geometry';
import { oldTownFootprints, oldTownOccluders } from './old-town-geometry';

export const DISTRICT_WIDTH = 2400;
export const DISTRICT_HEIGHT = 1600;

export type RegionId = 'hq' | 'oldTown' | 'campus' | 'harbor' | 'hill';

export interface Point { x: number; y: number }
export interface WorldBlocker extends WorldRect {}
export interface WorldPortal {
  x: number;
  y: number;
  width: number;
  height: number;
  target: RegionId;
  spawn: Point;
  unlock?: 'tutorial' | 'informant' | 'accounts';
}
export interface DistrictMap {
  id: RegionId;
  label: CopyKey;
  spawn: Point;
  overview: Point;
  portals: WorldPortal[];
  blockers: WorldBlocker[];
  /** Visual roof/eave masks. Never feed these to feet collision or navigation. */
  occluders?: WorldRect[];
}

// Trace vertices against the 420 × 280 reference. Feet collide with masonry,
// while the overhanging greenery is composited separately above the actor.
function edge(...coords: [number,number][]): WorldRect {
  const polygon=coords.map(([x,y])=>({x:x*DISTRICT_WIDTH/420,y:y*DISTRICT_HEIGHT/280}));
  const xs=polygon.map(p=>p.x),ys=polygon.map(p=>p.y);
  const x=Math.min(...xs),y=Math.min(...ys);
  return {x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y,polygon};
}

export const districtMaps: Record<RegionId, DistrictMap> = {
  hq: {
    id: 'hq', label: 'districtHQ', spawn: { x: 1190, y: 1120 }, overview: { x: 90, y: 160 },
    portals: [{ x: 2280, y: 700, width: 100, height: 190, target: 'oldTown', spawn: { x: 1600, y: 680 }, unlock: 'tutorial' }],
    occluders: [
      edge([0,178],[34,199],[40,215],[0,245]),
      edge([179,245],[209,237],[367,237],[420,214],[420,266],[179,266]),
    ],
    blockers: [
      edge([0,0],[420,0],[420,50],[391,81],[391,110],[356,132],[304,133],[304,119],[266,119],[266,133],[225,133],[221,118],[199,118],[189,111.5],[141,111.5],[130,122],[116,122],[116,130],[94,130],[94,122],[62,130],[52,145],[44,156],[0,164]),
      edge([0,185],[58,219],[58,280],[0,280]),
      edge([41,202],[48,188],[118,188],[129,201],[129,227],[44,227]),
      edge([323,190],[375,190],[399,162],[420,155],[420,280],[387,280],[385,247],[323,247]),
      edge([241,240],[420,239],[420,280],[241,280]),
      edge([54,240],[192,240],[192,263],[54,263]),
      { x: 0, y: 0, width: DISTRICT_WIDTH, height: 24 }, { x: 0, y: 0, width: 24, height: DISTRICT_HEIGHT }, { x: DISTRICT_WIDTH - 24, y: 0, width: 24, height: DISTRICT_HEIGHT }, { x: 0, y: DISTRICT_HEIGHT - 24, width: DISTRICT_WIDTH, height: 24 }],
  },
  oldTown: {
    id: 'oldTown', label: 'districtOldTown', spawn: { x: 1600, y: 680 }, overview: { x: 290, y: 120 },
    portals: [
      { x: 590, y: 575, width: 180, height: 100, target: 'hq', spawn: { x: 2180, y: 800 } },
      { x: 1450, y: 550, width: 180, height: 100, target: 'campus', spawn: { x: 1200, y: 1080 }, unlock: 'informant' },
      { x: 1410, y: 1400, width: 180, height: 100, target: 'harbor', spawn: { x: 2180, y: 800 }, unlock: 'informant' },
    ],
    blockers: [...oldTownFootprints, { x: 0, y: 0, width: DISTRICT_WIDTH, height: 24 }, { x: 0, y: 0, width: 24, height: DISTRICT_HEIGHT }, { x: DISTRICT_WIDTH - 24, y: 0, width: 24, height: DISTRICT_HEIGHT }, { x: 0, y: DISTRICT_HEIGHT - 24, width: DISTRICT_WIDTH, height: 24 }],
    occluders: oldTownOccluders,
  },
  campus: {
    id: 'campus', label: 'districtCampus', spawn: { x: 1200, y: 1080 }, overview: { x: 200, y: 255 },
    portals: [
      { x: 725, y: 756, width: 180, height: 100, target: 'oldTown', spawn: { x: 1600, y: 680 } },
      { x: 20, y: 700, width: 100, height: 190, target: 'harbor', spawn: { x: 2180, y: 800 } },
      { x: 2100, y: 700, width: 100, height: 190, target: 'hill', spawn: { x: 205, y: 800 }, unlock: 'accounts' },
    ],
    // Campus paving: navigation uses the feet. The arch and tree canopy are foreground layers.
    occluders: [
      {x:945,y:452,width:512,height:310,polygon:[{x:945,y:628},{x:1090,y:530},{x:1215,y:452},{x:1410,y:526},{x:1457,y:617},{x:1350,y:708},{x:1200,y:762},{x:1025,y:708}]},
      {x:1110,y:88,width:233,height:169},
    ],
    blockers: [
      {x:0,y:0,width:2400,height:298},
      {x:0,y:298,width:1124,height:100},{x:1326,y:298,width:1074,height:100},
      {x:0,y:398,width:1085,height:95},{x:1365,y:398,width:1035,height:95},
      {x:0,y:493,width:975,height:66},{x:1455,y:493,width:945,height:66},
      {x:0,y:559,width:824,height:80},{x:1580,y:559,width:820,height:80},
      {x:268,y:639,width:265,height:104},{x:1950,y:639,width:246,height:104},
      {x:1086,y:757,width:254,height:134},
      {x:842,y:716,width:51,height:79},{x:918,y:746,width:164,height:57},
      {x:1365,y:741,width:105,height:59},{x:1490,y:619,width:167,height:172},
      {x:0,y:828,width:765,height:760},{x:1625,y:863,width:775,height:737},
      {x:935,y:964,width:140,height:73},{x:1344,y:964,width:137,height:73},
      {x:764,y:1160,width:290,height:440},{x:1350,y:1160,width:280,height:440},
      { x: 0, y: 0, width: DISTRICT_WIDTH, height: 24 }, { x: 0, y: 0, width: 24, height: DISTRICT_HEIGHT }, { x: DISTRICT_WIDTH - 24, y: 0, width: 24, height: DISTRICT_HEIGHT }, { x: 0, y: DISTRICT_HEIGHT - 24, width: DISTRICT_WIDTH, height: 24 }],
  },
  harbor: {
    id: 'harbor', label: 'districtHarbor', spawn: { x: 2180, y: 800 }, overview: { x: 92, y: 312 },
    portals: [
      { x: 1810, y: 190, width: 180, height: 100, target: 'hq', spawn: { x: 2180, y: 800 } },
      { x: 2180, y: 20, width: 180, height: 100, target: 'oldTown', spawn: { x: 1600, y: 680 } },
      { x: 2280, y: 700, width: 100, height: 190, target: 'campus', spawn: { x: 640, y: 792 } },
    ],
    occluders: [edge([32,154],[74,142],[84,154],[84,193],[32,193])],
    blockers: [
      edge([0,0],[307,0],[301,39],[294,109],[266,127],[205,127],[183,128],[113,128],[100,127],[84,136],[82,190],[0,199]),
      edge([416,0],[420,0],[420,147],[385,136],[349,119],[345,103],[403,39]),
      edge([0,193],[112,193],[112,185],[164,185],[164,194],[210,194],[210,185],[235,185],[235,194],[302,197],[327,194],[382,194],[420,185],[420,280],[0,280]),
      {x:1637,y:881,width:31,height:180},
      { x: 0, y: 0, width: DISTRICT_WIDTH, height: 24 }, { x: 0, y: 0, width: 24, height: DISTRICT_HEIGHT }, { x: DISTRICT_WIDTH - 24, y: 0, width: 24, height: DISTRICT_HEIGHT }, { x: 0, y: DISTRICT_HEIGHT - 24, width: DISTRICT_WIDTH, height: 24 }],
  },
  hill: {
    id: 'hill', label: 'districtHill', spawn: { x: 205, y: 800 }, overview: { x: 295, y: 312 },
    portals: [
      { x: 20, y: 700, width: 100, height: 190, target: 'campus', spawn: { x: 1810, y: 788 } },
      { x: 1110, y: 1480, width: 180, height: 100, target: 'harbor', spawn: { x: 2100, y: 1080 }, unlock: 'accounts' },
    ],
    occluders: [
      edge([68,139],[151,143],[229,155],[371,164],[409,146],[420,155],[420,213],[389,221],[286,209],[178,196],[103,179],[68,161]),
    ],
    blockers: [
      edge([0,0],[420,0],[420,158],[395,164],[355,160],[295,147],[249,130],[157,138],[130,139],[85,139],[85,125],[96,103],[41,101],[0,107]),
      edge([0,124],[24,132],[21,160],[50,180],[86,192],[86,245],[86,258],[86,280],[0,280]),
      edge([69,149],[155,166],[218,178],[297,180],[381,184],[420,181],[420,224],[398,220],[378,239],[339,244],[115,238],[111,208],[109,194],[82,170]),
      edge([32,280],[68,256],[101,253],[118,272],[179,275],[232,276],[311,275],[355,262],[388,266],[420,246],[420,280]),
      { x: 0, y: 0, width: DISTRICT_WIDTH, height: 24 }, { x: 0, y: 0, width: 24, height: DISTRICT_HEIGHT }, { x: DISTRICT_WIDTH - 24, y: 0, width: 24, height: DISTRICT_HEIGHT }, { x: 0, y: DISTRICT_HEIGHT - 24, width: DISTRICT_WIDTH, height: 24 }],
  },
};

export interface InteractionChoice { label: CopyKey; reply: CopyKey; clue?: CopyKey }
export interface WorldInteraction {
  id: string;
  name: CopyKey;
  intro: CopyKey;
  x: number;
  y: number;
  atlasCell: number;
  region: RegionId;
  choices: InteractionChoice[];
}

export interface CompanionSnackSpot {
  id: string;
  region: RegionId;
  x: number;
  y: number;
  spirit: '獬豸' | '白泽' | '貔貅' | '麒麟' | '玄武' | '青龙';
  lesson: '明辨曲直' | '求证核实' | '守住边界' | '克制私欲' | '守责到底' | '公开透明';
}

export const companionSnackSpots: CompanionSnackSpot[] = [
  { id: 'hq-mint', region: 'hq', x: 1060, y: 1080, spirit: '獬豸', lesson: '明辨曲直' },
  { id: 'hq-plum', region: 'hq', x: 1650, y: 1000, spirit: '白泽', lesson: '求证核实' },
  { id: 'oldtown-pear', region: 'oldTown', x: 1420, y: 600, spirit: '貔貅', lesson: '守住边界' },
  { id: 'harbor-cake', region: 'harbor', x: 2050, y: 900, spirit: '麒麟', lesson: '克制私欲' },
  { id: 'campus-bean', region: 'campus', x: 1210, y: 1100, spirit: '玄武', lesson: '守责到底' },
  { id: 'hill-tea', region: 'hill', x: 360, y: 850, spirit: '青龙', lesson: '公开透明' },
];

export const worldInteractions: WorldInteraction[] = [
  { id: 'mentor', name: 'npcMentor', intro: 'mentorIntro', x: 820, y: 890, atlasCell: 1, region: 'hq', choices: [{ label: 'askHow', reply: 'mentorReply' }, { label: 'endTalk', reply: 'endTalk' }] },
  { id: 'supervisor', name: 'npcSupervisor', intro: 'supervisorIntro', x: 1390, y: 850, atlasCell: 0, region: 'hq', choices: [{ label: 'askMission', reply: 'supervisorReply' }] },
  { id: 'case-file', name: 'objectiveFile', intro: 'fileIntro', x: 1510, y: 1030, atlasCell: 0, region: 'hq', choices: [{ label: 'optionRecord', reply: 'resultRecord', clue: 'clueBudget' }, { label: 'optionMissingPage', reply: 'resultMissingPage', clue: 'clueMissingPage' }] },
  { id: 'colleague', name: 'npcColleague', intro: 'colleagueIntro', x: 1040, y: 1130, atlasCell: 7, region: 'campus', choices: [{ label: 'optionPolite', reply: 'resultPolite' }] },
  { id: 'informant', name: 'npcInformant', intro: 'informantIntro', x: 1180, y: 630, atlasCell: 2, region: 'oldTown', choices: [{ label: 'optionAskMeeting', reply: 'resultMeeting', clue: 'clueMeeting' }, { label: 'optionAskPackage', reply: 'resultPackage', clue: 'cluePackage' }] },
  { id: 'developer', name: 'npcDeveloper', intro: 'developerIntro', x: 1640, y: 840, atlasCell: 6, region: 'oldTown', choices: [{ label: 'optionPolite', reply: 'resultPolite' }] },
  { id: 'cafe-owner', name: 'npcCafe', intro: 'cafeIntro', x: 1210, y: 810, atlasCell: 3, region: 'harbor', choices: [{ label: 'optionCheckRegister', reply: 'resultRegister', clue: 'clueRegister' }] },
  { id: 'student', name: 'npcStudent', intro: 'studentIntro', x: 980, y: 930, atlasCell: 4, region: 'campus', choices: [{ label: 'optionStudentID', reply: 'resultStudentID', clue: 'clueStudentID' }] },
  { id: 'treasurer', name: 'npcTreasurer', intro: 'treasurerIntro', x: 1400, y: 922, atlasCell: 5, region: 'campus', choices: [{ label: 'optionAccount', reply: 'resultAccount', clue: 'clueAccounts' }] },
  { id: 'hill-guard', name: 'npcColleague', intro: 'colleagueIntro', x: 1250, y: 875, atlasCell: 7, region: 'hill', choices: [{ label: 'optionPolite', reply: 'resultPolite' }] },
];

export function unlocked(portal: WorldPortal, progress: { tutorialDone: boolean; informantInterviewed: boolean; hasAccountsClue: boolean }): boolean {
  if (portal.unlock === 'tutorial') return progress.tutorialDone;
  if (portal.unlock === 'informant') return progress.informantInterviewed;
  if (portal.unlock === 'accounts') return progress.hasAccountsClue;
  return true;
}

export function getPortalDestinations(area: RegionId, progress: Parameters<typeof unlocked>[1]): Array<{ target: RegionId; available: boolean }> {
  return districtMaps[area].portals.map((portal) => ({ target: portal.target, available: unlocked(portal, progress) }));
}
