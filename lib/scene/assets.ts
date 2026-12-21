import { Assets, Spritesheet, TextureSource, type Texture } from "pixi.js";

export interface Lot49Assets {
  /** Every atlas frame by name; frames carry their anchor. */
  frames: Record<string, Texture>;
  /** Standalone tiles that repeat (TilingSprite needs a whole texture). */
  tiles: Record<"grass" | "sidewalk" | "curb_back" | "curb_front" | "sky_gradient", Texture>;
}

const TILES = ["grass", "sidewalk", "curb_back", "curb_front", "sky_gradient"] as const;

/**
 * Load the Lot 49 art from /art (public/art). Nearest-neighbour sampling is set before any
 * load so pixels stay crisp at every integer scale. Loaded textures stay in Pixi's asset cache
 * on purpose, so a Strict Mode remount does not refetch them.
 */
export async function loadLot49Assets(): Promise<Lot49Assets> {
  TextureSource.defaultOptions.scaleMode = "nearest";
  const [sheet, ...tiles] = await Promise.all([
    Assets.load<Spritesheet>("/art/atlas/lot49.json"),
    ...TILES.map((name) =>
      Assets.load<Texture>({
        src: `/art/tiles/${name}.png`,
        data: { scaleMode: "nearest", addressMode: "repeat" },
      }),
    ),
  ]);
  return {
    frames: sheet.textures as Record<string, Texture>,
    tiles: Object.fromEntries(TILES.map((n, i) => [n, tiles[i]])) as Lot49Assets["tiles"],
  };
}
