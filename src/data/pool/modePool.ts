import type { MbtiPairKey } from "../../types/game";
import { KIDS_SCENARIOS } from "../kidsScenarios";
import { MZ_SCENARIOS } from "../mzScenarios";
import { buildMode, type ModeQuestion } from "./authoring";
import { KIDS_EI } from "./kids/ei";
import { KIDS_EI2 } from "./kids/ei2";
import { KIDS_JP } from "./kids/jp";
import { KIDS_JP2 } from "./kids/jp2";
import { KIDS_SN } from "./kids/sn";
import { KIDS_SN2 } from "./kids/sn2";
import { KIDS_TF } from "./kids/tf";
import { KIDS_TF2 } from "./kids/tf2";
import { MZ_EI } from "./mz/ei";
import { MZ_EI2 } from "./mz/ei2";
import { MZ_JP } from "./mz/jp";
import { MZ_JP2 } from "./mz/jp2";
import { MZ_SN } from "./mz/sn";
import { MZ_SN2 } from "./mz/sn2";
import { MZ_TF } from "./mz/tf";
import { MZ_TF2 } from "./mz/tf2";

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
  ...buildMode("kids", "kids-ei2-", KIDS_EI2),
  ...buildMode("kids", "kids-sn-", KIDS_SN),
  ...buildMode("kids", "kids-sn2-", KIDS_SN2),
  ...buildMode("kids", "kids-tf-", KIDS_TF),
  ...buildMode("kids", "kids-tf2-", KIDS_TF2),
  ...buildMode("kids", "kids-jp-", KIDS_JP),
  ...buildMode("kids", "kids-jp2-", KIDS_JP2),
];

export const MZ_POOL: ModeQuestion[] = [
  ...LEGACY_MZ,
  ...buildMode("mz", "mz-ei-", MZ_EI),
  ...buildMode("mz", "mz-ei2-", MZ_EI2),
  ...buildMode("mz", "mz-sn-", MZ_SN),
  ...buildMode("mz", "mz-sn2-", MZ_SN2),
  ...buildMode("mz", "mz-tf-", MZ_TF),
  ...buildMode("mz", "mz-tf2-", MZ_TF2),
  ...buildMode("mz", "mz-jp-", MZ_JP),
  ...buildMode("mz", "mz-jp2-", MZ_JP2),
];

export const MODE_POOLS = { kids: KIDS_POOL, mz: MZ_POOL } as const;
