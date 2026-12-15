// Official Musashi V4 deployment published by app.musashi.sundae.fi.
export const MUSASHI_SUNDAE_V4_DEPLOYMENT = {
  pool: "d7f5a4cf8d68763d23dd7c80de1a066b0951759311ce2a3f86229549",
  order: "7074e9a8d0038e6d83feda216c387ac945cd18c7e972e2fbae561922",
  settings: "ba07bb3dbbb0125fbb0d3b33a34e941104488651dc61785e760acffd",
  settingsPolicy: "086e2b20c7fcff8ce7ef27a04d245f18d91c5df2cab4a97ebe37e98d",
  poolPolicy: "12b552e4e713c1451657a7e5d51fb43d40aa8ec2dcd1f6ced86704e7",
  basic: "b5d62530a3e7676212968962aed565ec66b8da1f53f2ab9bbbbfcb69",
  fee: "69de4abcbc229433cda0ad1525d57bbbd69c440e7ede14d09610febd",
  constantProduct:
    "1178b68f197b5fb6ce626edda82722d01d05d0fe8f49d54aa0d5ec3b",
  constantSum: "cd2d5656f170b6bef6b4c70e5814be21e33161e23bf3b7627fb0c18d",
  stableswap: "",
  feeToken:
    "0020128fca9286ff1fbd16cf4ad458e149d4f67de43eb5a4cf6613d9d8a81aed",
} as const;

export const MUSASHI_SUNDAE_V4_REFERENCES = [
  [
    "order.spend",
    "7074e9a8d0038e6d83feda216c387ac945cd18c7e972e2fbae561922",
    "f62f8d3c8c9f6ed4b2c92200cce2af751508e0356c0364f36bdee7ee6008bb5b",
  ],
  [
    "basic_order.withdraw",
    "b5d62530a3e7676212968962aed565ec66b8da1f53f2ab9bbbbfcb69",
    "49b7b9b387144ec347a65b2bf19e7af4babdb9b1c596866c0e522892fda1dd21",
  ],
  [
    "fee_constraint.withdraw",
    "69de4abcbc229433cda0ad1525d57bbbd69c440e7ede14d09610febd",
    "329436ece70399f461bcee3b9a3235e0854e2ddd362d62595c7e87747d0b0b01",
  ],
] as const;
