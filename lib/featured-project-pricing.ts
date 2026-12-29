export const FEATURED_PROJECT_TIERS = {
  oss_top: {
    source: "open-source",
    label: "Open source · top row",
    amount: 2900,
    price: "$29",
    productId: "pdt_0Nv77pRDlgr0b1QE0bOZQ",
    productIdEnv: "DODO_FEATURED_OSS_TOP_PRODUCT_ID",
    testProductIdEnv: "DODO_TEST_FEATURED_OSS_TOP_PRODUCT_ID",
    slotKeys: ["oss-top-2", "oss-top-3", "oss-top-4"],
  },
  oss_second: {
    source: "open-source",
    label: "Open source · second row",
    amount: 1900,
    price: "$19",
    productId: "pdt_0Nv77voMumDX5V5V7U3Vb",
    productIdEnv: "DODO_FEATURED_OSS_SECOND_PRODUCT_ID",
    testProductIdEnv: "DODO_TEST_FEATURED_OSS_SECOND_PRODUCT_ID",
    slotKeys: ["oss-second-1", "oss-second-2", "oss-second-3", "oss-second-4"],
  },
  closed_source: {
    source: "closed-source",
    label: "Closed source · featured row",
    amount: 4900,
    price: "$49",
    productId: "pdt_0Nv781rLoMLSxmTERldxx",
    productIdEnv: "DODO_FEATURED_CLOSED_PRODUCT_ID",
    testProductIdEnv: "DODO_TEST_FEATURED_CLOSED_PRODUCT_ID",
    slotKeys: ["closed-2", "closed-3", "closed-4"],
  },
} as const;

export type FeaturedProjectTier = keyof typeof FEATURED_PROJECT_TIERS;
export type FeaturedProjectSource =
  (typeof FEATURED_PROJECT_TIERS)[FeaturedProjectTier]["source"];

export function isFeaturedProjectTier(value: string): value is FeaturedProjectTier {
  return Object.prototype.hasOwnProperty.call(FEATURED_PROJECT_TIERS, value);
}
