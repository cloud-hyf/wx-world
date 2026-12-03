/** HUD 初始状态。无后端，全部为内存态。 */

export interface HudState {
  runnerId: string;
  points: number;
  status: string;
}

export const INITIAL_HUD: HudState = {
  runnerId: "RX-000000",
  points: 0,
  status: "意识游离中",
};
