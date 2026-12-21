// "Lot 49 Daylight" master palette. Every pixel in the art pack comes from this list
// (plus a translucent shadow made from `outline`). Ramps run dark -> light.
export const PAL = {
  // Line work
  outline: "#1b1d2a",
  ink: "#2c3247",
  // Sky (top -> horizon) and atmosphere
  sky0: "#2f7fd6", sky1: "#4b97e6", sky2: "#6fb2f0", sky3: "#98cbf6", sky4: "#c2e2fa",
  haze0: "#8fb4d8", haze1: "#a9c8e4", haze2: "#c6dcef", hazeLeaf: "#6f9a8a",
  cloud0: "#b9d7f1", cloud1: "#e3f1fc", cloud2: "#ffffff",
  sun0: "#ffc23d", sun1: "#ffe27a", sun2: "#fff8d6",
  // Vegetation
  leaf0: "#173f2e", leaf1: "#245a37", leaf2: "#357a3f", leaf3: "#56a04a", leaf4: "#8cc65a", leaf5: "#c4e27a",
  bloom0: "#b0436f", bloom1: "#e07aa0", bloom2: "#f7b6cc",
  bark0: "#3f2a1e", bark1: "#6b4528", bark2: "#94643a",
  grass0: "#2f6b33", grass1: "#4a8c3a", grass2: "#6fae48",
  // Architecture
  stone0: "#8f7a58", stone1: "#bba37a", stone2: "#dccaa2", stone3: "#f1e6cc",
  glass0: "#1f4a73", glass1: "#2f6a9e", glass2: "#4f93c8", glass3: "#9fd3f2", glass4: "#e2f5ff",
  alu0: "#7d8896", alu1: "#b3bdc8", alu2: "#e4e9ee",
  brick0: "#6e3226", brick1: "#9a4a33", brick2: "#bf6a45",
  conc0: "#726e67", conc1: "#9d988e", conc2: "#c3bdb1", conc3: "#e2ddd2",
  // Ground
  asph0: "#33363e", asph1: "#40444d", asph2: "#4e535d", asph3: "#62676f",
  paint: "#f1efe4", paintY: "#f2c230",
  // Campus accents (inspired by, not copied from, the university's blue and orange)
  blue0: "#123f7a", blue1: "#1d5fae", blue2: "#3b86d6",
  orange0: "#b8541a", orange1: "#f07c22", orange2: "#ffab5c",
  // Vehicle paints (3-step ramps). The player owns the orange ramp; parked cars never use it.
  red0: "#7a1f27", red1: "#c2343d", red2: "#e8676a",
  green0: "#22463b", green1: "#3a7058", green2: "#64a07e",
  yellow0: "#9a7018", yellow1: "#d9a82c", yellow2: "#f4d36a",
  teal0: "#1d4f58", teal1: "#2f7f87", teal2: "#5fb6b5",
  black0: "#1f2128", black1: "#353944", black2: "#555b69",
  white0: "#a9adb3", white1: "#d8dbdf", white2: "#f6f7f8",
  plum0: "#3d2a6b", plum1: "#6a4bb0", plum2: "#a68be3",
  // Lights
  lamp: "#fff3b0", tail0: "#8e1a1a", tail1: "#ff4a3a",
};

/** Paint ramps available for parked cars (deterministically assigned per stall). */
export const CAR_PAINTS = {
  red: ["red0", "red1", "red2"],
  blue: ["blue0", "blue1", "blue2"],
  silver: ["alu0", "alu1", "alu2"],
  white: ["white0", "white1", "white2"],
  black: ["black0", "black1", "black2"],
  green: ["green0", "green1", "green2"],
  yellow: ["yellow0", "yellow1", "yellow2"],
  teal: ["teal0", "teal1", "teal2"],
};
export const PLAYER_PAINT = ["orange0", "orange1", "orange2"];

/** Shadows: the outline colour at ~35% opacity. */
export const SHADOW = [0x1b, 0x1d, 0x2a, 90];
