export type MusicMood = "joyful" | "calm";

export interface MusicTrack {
  id: string;
  file: string;
  src: string;
  /** Human label shown in the music pill / popover. */
  label: string;
  /** Compact label for narrow screens. */
  shortLabel: string;
  mood: MusicMood;
  /** Tempo in beats per minute for gentle mascot & equalizer sync. */
  bpm: number;
}

/**
 * Central registry for Triad's garden soundtrack.
 * The two joyful tracks are the default cycle on the menu and in matches;
 * the calm tracks remain selectable in the audio popover.
 */
export const MUSIC_TRACKS: MusicTrack[] = [
  {
    id: "joyful-garden-1",
    file: "joyful-garden-1.mp3",
    src: "/audio/joyful-garden-1.mp3",
    label: "Garden Bloom — Upbeat",
    shortLabel: "Garden Bloom",
    mood: "joyful",
    bpm: 122,
  },
  {
    id: "joyful-garden-2",
    file: "joyful-garden-2.mp3",
    src: "/audio/joyful-garden-2.mp3",
    label: "Sunny Hop — Joyful",
    shortLabel: "Sunny Hop",
    mood: "joyful",
    bpm: 132,
  },
  {
    id: "seven-golden-blooms",
    file: "Seven_Golden_Blooms.mp3",
    src: "/audio/Seven_Golden_Blooms.mp3",
    label: "Seven Golden Blooms",
    shortLabel: "Seven Blooms",
    mood: "calm",
    bpm: 84,
  },
  {
    id: "sunlight-on-clay",
    file: "Sunlight_on_Clay.mp3",
    src: "/audio/Sunlight_on_Clay.mp3",
    label: "Sunlight on Clay",
    shortLabel: "Sunlight",
    mood: "calm",
    bpm: 92,
  },
];

export const JOYFUL_TRACKS = MUSIC_TRACKS.filter((t) => t.mood === "joyful");

export function getTrack(id: string | null | undefined): MusicTrack {
  return MUSIC_TRACKS.find((t) => t.id === id) ?? MUSIC_TRACKS[0];
}

export function nextJoyfulTrack(currentId: string): MusicTrack {
  const list = JOYFUL_TRACKS;
  const index = list.findIndex((t) => t.id === currentId);
  return list[(index + 1) % list.length] ?? list[0];
}

export function nextAnyTrack(currentId: string): MusicTrack {
  const index = MUSIC_TRACKS.findIndex((t) => t.id === currentId);
  return MUSIC_TRACKS[(index + 1) % MUSIC_TRACKS.length] ?? MUSIC_TRACKS[0];
}
