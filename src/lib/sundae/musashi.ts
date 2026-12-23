// Official Musashi V4 deployment published by api.musashi.sundae.fi/graphql.
export const MUSASHI_SUNDAE_V4_DEPLOYMENT = {
  pool: "907aea972cc4ffc9fb8e762f924fdfc1e35167679a7cfc0a3c26c417",
  order: "5cb938952c1ff5dfe561fda868457334af6a2d6afb1e3bba780e0cc2",
  settings: "8a5905f083c5b840e58c99641c96c3633e27011f313072bb84b0b107",
  settingsPolicy: "259abcecf728bba9a92f0d10e3a7818c40fbb3b8310c68b5b4d1004d",
  poolPolicy: "1ee3de994ccc37911e5b46bb6317089aebd5c41d5f5cadf2ed8b8b06",
  basic: "86623dbeddaa4465eaf71d9307c87ecfbeac85e7e1bec2bf2501b4df",
  fee: "1154e15458e45415e071559a6474a7442ec85ac7cc92a366f55e7014",
  constantProduct:
    "52632b6a310514f3fc33c33554a9152b8a88ae5bf49f9ad127a3c3d9",
  constantSum: "08aae2f035054b597a9e1e02eed3cddd0f97c3444e71d54b7715c807",
  stableswap: "510e92f2984ba9cfc66be12719422a9731a6fd6bed4306aeccf7d92d",
  feeToken:
    "003331dc3030c5a26bad0f2b97144dcd9967b704dfa0a447e7f54c5a3b19196c",
} as const;

export const MUSASHI_SUNDAE_V4_REFERENCES = [
  [
    "order.spend",
    "5cb938952c1ff5dfe561fda868457334af6a2d6afb1e3bba780e0cc2",
    "b1661f6fbd2b689172390a66b122be1a15a576eb083ba0ba2195ffc5c6daaa85",
  ],
  [
    "basic_order.withdraw",
    "86623dbeddaa4465eaf71d9307c87ecfbeac85e7e1bec2bf2501b4df",
    "9437ada386ef2db3d3355dc9ff28605cbbba59ed90be8d6b8ebc6b2bc309d17c",
  ],
  [
    "fee_constraint.withdraw",
    "1154e15458e45415e071559a6474a7442ec85ac7cc92a366f55e7014",
    "6f2ea43f348986de85388f300f8f431bf8074d0817dac6dd0ee5cc9f18152b39",
  ],
] as const;
