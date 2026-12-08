import type { EntryKind } from "./contract";
import type { FinanceProfile } from "./api";
import type { FinanceT } from "./i18n";

// ============================================================
// The three money spaces. One set of screens: what changes from
// a vendor to an agency to a courier is where it lives and how
// it is worded, never what the figures are or where they come
// from. The words of each space are in `finance.spaces.<profile>`.
// ============================================================

export interface FinanceSpace {
  profile: FinanceProfile;
  /** Root of the space: its overview. */
  base: string;
  /** The kinds of entry this profile can have, in the order of the filter. */
  kinds: EntryKind[];
  /** Whether cash is collected for others (`cash_held` of the summary). */
  holdsCash: boolean;
}

/**
 * The words of a space. `settlementNote` says when money reaches the wallet:
 * funds still within the guarantee period are in no wallet and have no
 * figure, this sentence stands in their place, rather than an estimate that a
 * return or a dispute could prove wrong.
 */
export function spaceWording(profile: FinanceProfile, t: FinanceT) {
  return {
    title: t(`spaces.${profile}.title`),
    balanceLabel: t(`spaces.${profile}.balanceLabel`),
    totalLabel: t(`spaces.${profile}.totalLabel`),
    monthLabel: t(`spaces.${profile}.monthLabel`),
    chartTitle: t(`spaces.${profile}.chartTitle`),
    earnings: (count: number) => t(`spaces.${profile}.earnings`, { count }),
    settlementNote: t(`spaces.${profile}.settlementNote`),
    recentTitle: t(`spaces.${profile}.recentTitle`),
    historyTitle: t(`spaces.${profile}.historyTitle`),
  };
}

export type SpaceWording = ReturnType<typeof spaceWording>;

const paths = (base: string) => ({
  overview: base,
  history: `${base}/history`,
  withdrawals: `${base}/withdrawals`,
  withdraw: `${base}/withdraw`,
  methods: `${base}/methods`,
});

export const FINANCE_SPACES: Record<FinanceProfile, FinanceSpace> = {
  vendor: {
    profile: "vendor",
    base: "/vendor/wallet",
    kinds: ["sale", "withdrawal", "withdrawal_released", "dispute", "adjustment"],
    holdsCash: false,
  },
  agency: {
    profile: "agency",
    base: "/agency/earnings",
    kinds: ["delivery", "withdrawal", "withdrawal_released", "dispute", "adjustment"],
    holdsCash: true,
  },
  courier: {
    profile: "courier",
    base: "/driver/earnings",
    kinds: ["delivery", "withdrawal", "withdrawal_released", "dispute", "adjustment"],
    holdsCash: true,
  },
};

export const financePaths = (space: FinanceSpace) => paths(space.base);
