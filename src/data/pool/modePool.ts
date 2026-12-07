import type { MbtiPairKey } from "../../types/game";
import { KIDS_SCENARIOS } from "../kidsScenarios";
import { MZ_SCENARIOS } from "../mzScenarios";
import { buildMode, type ModeQuestion } from "./authoring";
import { KIDS_EI } from "./kids/ei";
import { KIDS_JP } from "./kids/jp";
import { KIDS_SN } from "./kids/sn";
import { KIDS_TF } from "./kids/tf";
import { MZ_EI } from "./mz/ei";
import { MZ_JP } from "./mz/jp";
import { MZ_SN } from "./mz/sn";
import { MZ_TF } from "./mz/tf";

/**
 * 어린이(80) · MZ(80) 문제 은행.
 * 기존 10문항·12문항은 그대로 넣고, 축 표시만 붙였습니다.
 */
const LEGACY_KIDS_AXIS: Record<string, MbtiPairKey> = {
  k01: "EI",
  k02: "SN",
  k03: "JP",
  k04: "TF",
  k05: "EI",
  k06: "SN",
  k07: "TF",
  k08: "JP",
  k09: "EI",
  k10: "SN",
};

const LEGACY_MZ_AXIS: Record<string, MbtiPairKey> = {
  m01: "SN",
  m02: "EI",
  m03: "SN",
  m04: "JP",
  m05: "EI",
  m06: "SN",
  m07: "EI",
  m08: "TF",
  m09: "JP",
  m10: "EI",
  m11: "SN",
  m12: "JP",
};

const LEGACY_KIDS: ModeQuestion[] = KIDS_SCENARIOS.map((scenario) => ({
  ...scenario,
  axis: LEGACY_KIDS_AXIS[scenario.id] ?? "EI",
}));

const LEGACY_MZ: ModeQuestion[] = MZ_SCENARIOS.map((scenario) => ({
  ...scenario,
  axis: LEGACY_MZ_AXIS[scenario.id] ?? "SN",
}));

export const KIDS_POOL: ModeQuestion[] = [
  ...LEGACY_KIDS,
  ...buildMode("kids", "kids-ei-", KIDS_EI),
  ...buildMode("kids", "kids-sn-", KIDS_SN),
  ...buildMode("kids", "kids-tf-", KIDS_TF),
  ...buildMode("kids", "kids-jp-", KIDS_JP),
];

export const MZ_POOL: ModeQuestion[] = [
  ...LEGACY_MZ,
  ...buildMode("mz", "mz-ei-", MZ_EI),
  ...buildMode("mz", "mz-sn-", MZ_SN),
  ...buildMode("mz", "mz-tf-", MZ_TF),
  ...buildMode("mz", "mz-jp-", MZ_JP),
];

export const MODE_POOLS = { kids: KIDS_POOL, mz: MZ_POOL } as const;
