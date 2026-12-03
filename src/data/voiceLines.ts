/**
 * 主神播报台词池。tone 决定字幕条的强调程度：
 * system 常温陈述 / verdict 判决 / warning 警告（猩红）。
 */

export type VoiceTone = "system" | "verdict" | "warning";

export interface VoiceLine {
  id: string;
  text: string;
  tone: VoiceTone;
}

export const INTRO_LINES: VoiceLine[] = [
  { id: "intro-1", text: "检测到生命体征……", tone: "system" },
  { id: "intro-2", text: "轮回者编号已生成，身份确认完成。", tone: "system" },
  { id: "intro-3", text: "欢迎来到主神空间。", tone: "verdict" },
];

export const SPACE_ENTER_LINE: VoiceLine = {
  id: "space-enter",
  text: "主神就在那里。试着触碰它。",
  tone: "system",
};

export const CLICK_LINES: VoiceLine[] = [
  { id: "click-1", text: "你唤醒了主神，但它并不关心你的来意。", tone: "verdict" },
  { id: "click-2", text: "奖励点数不足以兑换任何东西。去完成任务。", tone: "system" },
  { id: "click-3", text: "主神不会回答无意义的问题。", tone: "verdict" },
  { id: "click-4", text: "距离下一次任务开启，还有很久。", tone: "warning" },
];
