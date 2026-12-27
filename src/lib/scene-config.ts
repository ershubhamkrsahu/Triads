import type { Season, TimeOfDay } from "./atmosphere";
import { cellCoords, type Cell } from "./game";

/**
 * Triad palette: sunlit ivory, walnut, sage, cobalt X and coral-pink O.
 * Keep these values in sync with the CSS custom properties in globals.css.
 */
export const PALETTE = {
  ink: "#3D2B22",
  inkSoft: "#7C6758",
  cream: "#F6F1E7",
  pad: "#FFFDF8",
  tan: "#E9DDCE",
  wood: "#5E3B28",
  brass: "#D8B36A",
  blue: "#2874F0",
  blueGlow: "#9CC4FF",
  pink: "#F05D74",
  pinkGlow: "#FFB3C0",
  sage: "#6B9E78",
  purple: "#7B6CA8",
  yellow: "#F4C765",
  grass: "#A9CE9B",
  grassLight: "#C9E3B8",
  grassDeep: "#86AD7C",
  white: "#FFFFFF",
} as const;

export const CELL_SPACING = 1.55;
export const PAD_Y = 0.325;
export const MARK_Y = 0.36;
/** Garden ground surface height (top of the lawn). */
export const GROUND_Y = -0.6;
export const VIEW_SIZE = 12.0;

export function cellWorldPosition(cell: Cell): [number, number, number] {
  const [col, row] = cellCoords(cell);
  return [(col - 1) * CELL_SPACING, PAD_Y, (row - 1) * CELL_SPACING];
}

export const MODEL_FILES = [
  "board.glb",
  "cell-pad.glb",
  "mark-x.glb",
  "mark-o.glb",
  "figurine-x.glb",
  "figurine-o.glb",
  "plant.glb",
  "succulent.glb",
  "bush.glb",
  "fence.glb",
  "fairy-lights.glb",
  "stone.glb",
  "flower.glb",
  "sparkle.glb",
  "flagstone.glb",
  "lantern.glb",
  "trellis.glb",
  "tree.glb",
  "bench.glb",
  "watering-can.glb",
  "butterfly.glb",
  "pine-tree.glb",
  "arch.glb",
  "birdbath.glb",
  "planter.glb",
  "mushrooms.glb",
  "log-pile.glb",
  "lamppost.glb",
  "grass-tuft.glb",
] as const;

export interface GardenTheme {
  sky: {
    top: string;
    horizon: string;
    ground: string;
    sun: string;
    sunStrength: number;
  };
  fog: {
    color: string;
    density: number;
  };
  lighting: {
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    keyColor: string;
    keyIntensity: number;
    keyPos: [number, number, number];
    fillColor: string;
    fillIntensity: number;
    rimColor: string;
    rimIntensity: number;
    exposure: number;
    haloColor: string;
    haloOpacity: number;
    lanternPointColor: string;
    lanternPointIntensity: number;
    lanternGlowBase: number;
    fairyBaseOpacity: number;
    bulbEmissive: number;
  };
  surfaces: {
    lawnTint: string;
    lawnRim: string;
    patchLight: string;
    patchDeep: string;
    patioTint: string;
    patioCurb: string;
    patioSlab: string;
  };
  foliage: {
    green: string;
    greenDeep: string;
    leaf: string;
    leafLight: string;
    olive: string;
    moss: string;
  };
  blossoms: {
    pink: string;
    soft: string;
    daisy: string;
    lavender: string;
    yellow: string;
  };
  particles: {
    pollenColor: string;
    pollenOpacity: number;
    pollenScale: number;
    petals: [string, string, string, string, string];
    petalOpacity: number;
    petalScale: number;
    butterfliesVisible: boolean;
  };
}

const SEASON_SURFACES: Record<
  Season,
  {
    day: GardenTheme["surfaces"];
    night: GardenTheme["surfaces"];
    foliage: GardenTheme["foliage"];
    blossoms: GardenTheme["blossoms"];
    petals: [string, string, string, string, string];
    petalScale: number;
    butterfliesDay: boolean;
  }
> = {
  spring: {
    day: {
      lawnTint: "#9FD18F",
      lawnRim: "#7EA972",
      patchLight: "#C2E3B1",
      patchDeep: "#85B47A",
      patioTint: "#FFFFFF",
      patioCurb: "#DDD4C2",
      patioSlab: "#BFB29B",
    },
    night: {
      lawnTint: "#466858",
      lawnRim: "#354F44",
      patchLight: "#557D69",
      patchDeep: "#395749",
      patioTint: "#B7C2CE",
      patioCurb: "#8E99A8",
      patioSlab: "#6F7886",
    },
    foliage: {
      green: "#F6B9CE",
      greenDeep: "#529B65",
      leaf: "#6CBF75",
      leafLight: "#FFD8E6",
      olive: "#8BC27A",
      moss: "#78A464",
    },
    blossoms: {
      pink: "#FF84B2",
      soft: "#FFD3E3",
      daisy: "#FFFDF6",
      lavender: "#BBA6EC",
      yellow: "#FFE084",
    },
    petals: ["#FF9BC0", "#FFD4E4", "#FFEAF2", "#FFF8F0", "#FFAEC9"],
    petalScale: 1.12,
    butterfliesDay: true,
  },
  summer: {
    day: {
      lawnTint: "#A7D292",
      lawnRim: "#86AD7C",
      patchLight: "#C9E3B8",
      patchDeep: "#86AD7C",
      patioTint: "#FFFFFF",
      patioCurb: "#D4CBB8",
      patioSlab: "#B7AB93",
    },
    night: {
      lawnTint: "#426350",
      lawnRim: "#314B3C",
      patchLight: "#527963",
      patchDeep: "#365344",
      patioTint: "#B4BEC8",
      patioCurb: "#8A949E",
      patioSlab: "#6C747E",
    },
    foliage: {
      green: "#61AD6A",
      greenDeep: "#478C56",
      leaf: "#4FA35F",
      leafLight: "#92D47B",
      olive: "#769F5C",
      moss: "#6D8E52",
    },
    blossoms: {
      pink: "#FF82AE",
      soft: "#FFBFD5",
      daisy: "#FFFCF4",
      lavender: "#9B89D9",
      yellow: "#FFD166",
    },
    petals: ["#F05D74", "#FFD0DC", "#F7E3B8", "#F6F1E7", "#FF9BB6"],
    petalScale: 1,
    butterfliesDay: true,
  },
  autumn: {
    day: {
      lawnTint: "#CEB56D",
      lawnRim: "#A6894D",
      patchLight: "#DFC883",
      patchDeep: "#AD9054",
      patioTint: "#F7EDE0",
      patioCurb: "#CFC0AA",
      patioSlab: "#B3A189",
    },
    night: {
      lawnTint: "#6A5A42",
      lawnRim: "#4D4030",
      patchLight: "#7B694E",
      patchDeep: "#574936",
      patioTint: "#C4B9B2",
      patioCurb: "#988D89",
      patioSlab: "#786E6B",
    },
    foliage: {
      green: "#DC7A3A",
      greenDeep: "#B54A30",
      leaf: "#E5A13E",
      leafLight: "#F2C35D",
      olive: "#A3803B",
      moss: "#8D8B46",
    },
    blossoms: {
      pink: "#E3683B",
      soft: "#F6BE65",
      daisy: "#FFF1CF",
      lavender: "#C46B57",
      yellow: "#FFCA4B",
    },
    petals: ["#DF6E35", "#C7462B", "#EEAB3F", "#F2C864", "#D08438"],
    petalScale: 1.18,
    butterfliesDay: true,
  },
  winter: {
    day: {
      lawnTint: "#EEF6FB",
      lawnRim: "#C7D8E6",
      patchLight: "#FFFFFF",
      patchDeep: "#D3E4F0",
      patioTint: "#EEF4F8",
      patioCurb: "#D2DFE8",
      patioSlab: "#B4C3D0",
    },
    night: {
      lawnTint: "#7D95B0",
      lawnRim: "#5E7490",
      patchLight: "#98AFC9",
      patchDeep: "#657B96",
      patioTint: "#BACAD9",
      patioCurb: "#93A4B6",
      patioSlab: "#738394",
    },
    foliage: {
      green: "#567E6D",
      greenDeep: "#395D4E",
      leaf: "#CEDFE9",
      leafLight: "#F2F8FC",
      olive: "#6C8D7E",
      moss: "#B4C9D6",
    },
    blossoms: {
      pink: "#DFECF7",
      soft: "#F5FAFE",
      daisy: "#FFFFFF",
      lavender: "#9BBBD9",
      yellow: "#CFE4F5",
    },
    petals: ["#FFFFFF", "#EBF6FF", "#DCEFFC", "#FFFFFF", "#CFE6FA"],
    petalScale: 0.88,
    butterfliesDay: false,
  },
};

const TIME_RIGS: Record<
  TimeOfDay,
  Record<
    Season,
    {
      sky: GardenTheme["sky"];
      fog: GardenTheme["fog"];
      lighting: GardenTheme["lighting"];
      pollenColor: string;
      pollenOpacity: number;
      pollenScale: number;
      petalOpacity: number;
    }
  >
> = {
  day: {
    spring: {
      sky: { top: "#CBE7F7", horizon: "#F3EBD8", ground: "#EBE7CE", sun: "#FFF2D2", sunStrength: 0.42 },
      fog: { color: "#EBE7CE", density: 0.0135 },
      lighting: {
        hemiSky: "#DFF1FF",
        hemiGround: "#84A66A",
        hemiIntensity: 0.96,
        keyColor: "#FFF0D6",
        keyIntensity: 2.22,
        keyPos: [6.5, 14, 7.5],
        fillColor: "#D8EEFF",
        fillIntensity: 0.54,
        rimColor: "#FFE6BC",
        rimIntensity: 0.48,
        exposure: 1.07,
        haloColor: "#FFF3CB",
        haloOpacity: 0.28,
        lanternPointColor: "#FFC66D",
        lanternPointIntensity: 0.14,
        lanternGlowBase: 0.08,
        fairyBaseOpacity: 0.09,
        bulbEmissive: 0.28,
      },
      pollenColor: "#FFF2C2",
      pollenOpacity: 0.82,
      pollenScale: 1,
      petalOpacity: 0.92,
    },
    summer: {
      sky: { top: "#CDE6EF", horizon: "#E8E5C3", ground: "#E3E0BF", sun: "#FFF1D4", sunStrength: 0.42 },
      fog: { color: "#E3E0BF", density: 0.014 },
      lighting: {
        hemiSky: "#D9EFFF",
        hemiGround: "#7B9B60",
        hemiIntensity: 0.94,
        keyColor: "#FFEFD0",
        keyIntensity: 2.25,
        keyPos: [6.5, 14, 7.5],
        fillColor: "#D6EEFF",
        fillIntensity: 0.52,
        rimColor: "#FFE3B3",
        rimIntensity: 0.48,
        exposure: 1.08,
        haloColor: "#FFF3CB",
        haloOpacity: 0.28,
        lanternPointColor: "#FFC66D",
        lanternPointIntensity: 0.14,
        lanternGlowBase: 0.08,
        fairyBaseOpacity: 0.09,
        bulbEmissive: 0.28,
      },
      pollenColor: "#FFF0B8",
      pollenOpacity: 0.84,
      pollenScale: 1,
      petalOpacity: 0.9,
    },
    autumn: {
      sky: { top: "#BDD0E4", horizon: "#F3D7B3", ground: "#E7CEAC", sun: "#FFD38A", sunStrength: 0.5 },
      fog: { color: "#E7CEAC", density: 0.0145 },
      lighting: {
        hemiSky: "#DCE6F2",
        hemiGround: "#9D7D4E",
        hemiIntensity: 0.9,
        keyColor: "#FFDAA6",
        keyIntensity: 2.3,
        keyPos: [7.5, 12.2, 7.2],
        fillColor: "#E0E6F4",
        fillIntensity: 0.48,
        rimColor: "#FFC782",
        rimIntensity: 0.56,
        exposure: 1.06,
        haloColor: "#FFDE9E",
        haloOpacity: 0.34,
        lanternPointColor: "#FFBC5E",
        lanternPointIntensity: 0.18,
        lanternGlowBase: 0.1,
        fairyBaseOpacity: 0.11,
        bulbEmissive: 0.34,
      },
      pollenColor: "#FFE099",
      pollenOpacity: 0.78,
      pollenScale: 1,
      petalOpacity: 0.94,
    },
    winter: {
      sky: { top: "#C7DFEE", horizon: "#EDF4F8", ground: "#E3EDF5", sun: "#FFFFFF", sunStrength: 0.34 },
      fog: { color: "#E3EDF5", density: 0.014 },
      lighting: {
        hemiSky: "#E8F4FF",
        hemiGround: "#9DB2C2",
        hemiIntensity: 1.02,
        keyColor: "#F9FBFF",
        keyIntensity: 2.1,
        keyPos: [6.2, 13.5, 7.5],
        fillColor: "#DCEEFF",
        fillIntensity: 0.58,
        rimColor: "#E4F2FF",
        rimIntensity: 0.46,
        exposure: 1.05,
        haloColor: "#FFFFFF",
        haloOpacity: 0.24,
        lanternPointColor: "#FFC978",
        lanternPointIntensity: 0.22,
        lanternGlowBase: 0.11,
        fairyBaseOpacity: 0.12,
        bulbEmissive: 0.35,
      },
      pollenColor: "#FFFFFF",
      pollenOpacity: 0.74,
      pollenScale: 0.9,
      petalOpacity: 0.95,
    },
  },
  night: {
    spring: {
      sky: { top: "#19203E", horizon: "#323D68", ground: "#283358", sun: "#D8E4FF", sunStrength: 0.22 },
      fog: { color: "#283358", density: 0.016 },
      lighting: {
        hemiSky: "#7D95D6",
        hemiGround: "#2E3C49",
        hemiIntensity: 0.74,
        keyColor: "#B7CCFF",
        keyIntensity: 1.32,
        keyPos: [-5.5, 13.8, 6.8],
        fillColor: "#5E7AB8",
        fillIntensity: 0.46,
        rimColor: "#FFD79E",
        rimIntensity: 0.44,
        exposure: 1.04,
        haloColor: "#C8DAFF",
        haloOpacity: 0.2,
        lanternPointColor: "#FFBF66",
        lanternPointIntensity: 3.1,
        lanternGlowBase: 0.86,
        fairyBaseOpacity: 0.82,
        bulbEmissive: 2.8,
      },
      pollenColor: "#FFE875",
      pollenOpacity: 0.95,
      pollenScale: 1.35,
      petalOpacity: 0.78,
    },
    summer: {
      sky: { top: "#13203A", horizon: "#253F5A", ground: "#20364D", sun: "#D7EAFF", sunStrength: 0.22 },
      fog: { color: "#20364D", density: 0.016 },
      lighting: {
        hemiSky: "#6D93CE",
        hemiGround: "#28403D",
        hemiIntensity: 0.72,
        keyColor: "#B2CFFF",
        keyIntensity: 1.3,
        keyPos: [-5.5, 14, 6.8],
        fillColor: "#5278B4",
        fillIntensity: 0.45,
        rimColor: "#FFD48C",
        rimIntensity: 0.44,
        exposure: 1.04,
        haloColor: "#CBE3FF",
        haloOpacity: 0.2,
        lanternPointColor: "#FFC061",
        lanternPointIntensity: 3.25,
        lanternGlowBase: 0.88,
        fairyBaseOpacity: 0.84,
        bulbEmissive: 2.9,
      },
      pollenColor: "#E8FF78",
      pollenOpacity: 0.96,
      pollenScale: 1.4,
      petalOpacity: 0.7,
    },
    autumn: {
      sky: { top: "#221A34", horizon: "#43304B", ground: "#342840", sun: "#FFE2AE", sunStrength: 0.28 },
      fog: { color: "#342840", density: 0.0165 },
      lighting: {
        hemiSky: "#8C82BA",
        hemiGround: "#3F3134",
        hemiIntensity: 0.72,
        keyColor: "#FFD79E",
        keyIntensity: 1.32,
        keyPos: [-5.5, 13.5, 6.8],
        fillColor: "#6B679E",
        fillIntensity: 0.45,
        rimColor: "#FFB96B",
        rimIntensity: 0.5,
        exposure: 1.05,
        haloColor: "#FFE2AE",
        haloOpacity: 0.24,
        lanternPointColor: "#FFB655",
        lanternPointIntensity: 3.35,
        lanternGlowBase: 0.9,
        fairyBaseOpacity: 0.86,
        bulbEmissive: 3.0,
      },
      pollenColor: "#FFD86B",
      pollenOpacity: 0.94,
      pollenScale: 1.32,
      petalOpacity: 0.76,
    },
    winter: {
      sky: { top: "#152238", horizon: "#2D4565", ground: "#253B55", sun: "#E6F3FF", sunStrength: 0.25 },
      fog: { color: "#253B55", density: 0.0155 },
      lighting: {
        hemiSky: "#8CB0E0",
        hemiGround: "#485C72",
        hemiIntensity: 0.82,
        keyColor: "#CFE4FF",
        keyIntensity: 1.42,
        keyPos: [-5.2, 13.8, 6.8],
        fillColor: "#6A8EC2",
        fillIntensity: 0.52,
        rimColor: "#FFD8A0",
        rimIntensity: 0.46,
        exposure: 1.06,
        haloColor: "#DCF0FF",
        haloOpacity: 0.24,
        lanternPointColor: "#FFC46E",
        lanternPointIntensity: 3.2,
        lanternGlowBase: 0.88,
        fairyBaseOpacity: 0.86,
        bulbEmissive: 2.95,
      },
      pollenColor: "#EBF7FF",
      pollenOpacity: 0.82,
      pollenScale: 1.05,
      petalOpacity: 0.88,
    },
  },
};

export function getGardenTheme(timeOfDay: TimeOfDay, season: Season): GardenTheme {
  const s = SEASON_SURFACES[season];
  const rig = TIME_RIGS[timeOfDay][season];
  return {
    sky: rig.sky,
    fog: rig.fog,
    lighting: rig.lighting,
    surfaces: timeOfDay === "night" ? s.night : s.day,
    foliage: s.foliage,
    blossoms: s.blossoms,
    particles: {
      pollenColor: rig.pollenColor,
      pollenOpacity: rig.pollenOpacity,
      pollenScale: rig.pollenScale,
      petals: s.petals,
      petalOpacity: rig.petalOpacity,
      petalScale: s.petalScale,
      butterfliesVisible: timeOfDay === "day" && s.butterfliesDay,
    },
  };
}
