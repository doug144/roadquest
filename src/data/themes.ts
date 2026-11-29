import type { ThemeId } from '../types/trip';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  subtitle: string;
  isDark: boolean;
  mapColorScheme: 'LIGHT' | 'DARK';
  artworkUrl?: string;
  // 60-30-10 Token system
  canvasBg: string;
  surfaceBg: string;
  surfaceMutedBg: string;
  borderColor: string;
  textPrimary: string;
  textSecondary: string;
  accentBg: string;
  accentText: string;
  accentRing: string;
  accentHex: string;
  routeStrokeHex: string;
  routeCompletedHex: string;
  vehicleLabel: string;
}

export const THEMES: Record<ThemeId, ThemeDefinition> = {
  atlas: {
    id: 'atlas',
    name: 'Classic Atlas',
    subtitle: 'Warm parchment & brass compass',
    isDark: false,
    mapColorScheme: 'LIGHT',
    canvasBg: 'bg-[#F7F3EA]',
    surfaceBg: 'bg-[#FFFDF8]',
    surfaceMutedBg: 'bg-[#EFE8D8]',
    borderColor: 'border-[#DFD5C0]',
    textPrimary: 'text-[#17253B]',
    textSecondary: 'text-[#526075]',
    accentBg: 'bg-[#C2592B]',
    accentText: 'text-[#C2592B]',
    accentRing: 'ring-[#C2592B]/30',
    accentHex: '#C2592B',
    routeStrokeHex: '#17253B',
    routeCompletedHex: '#C2592B',
    vehicleLabel: 'Road Cruiser',
  },
  dino: {
    id: 'dino',
    name: 'Dinosaurs',
    subtitle: 'Prehistoric ferns, fossils & T-Rex pals',
    isDark: true,
    mapColorScheme: 'DARK',
    artworkUrl: '/src/assets/images/theme_dino_art_1795109337872.jpg',
    canvasBg: 'bg-[#12241A]',
    surfaceBg: 'bg-[#1B3325]',
    surfaceMutedBg: 'bg-[#234130]',
    borderColor: 'border-[#2E543E]',
    textPrimary: 'text-[#F5F7EC]',
    textSecondary: 'text-[#B5C9B8]',
    accentBg: 'bg-[#E59824]',
    accentText: 'text-[#F6B445]',
    accentRing: 'ring-[#E59824]/40',
    accentHex: '#E59824',
    routeStrokeHex: '#4F7E62',
    routeCompletedHex: '#F6B445',
    vehicleLabel: 'Dino Safari Jeep',
  },
  space: {
    id: 'space',
    name: 'Space Exploration',
    subtitle: 'Starship rocket, Saturn & constellations',
    isDark: true,
    mapColorScheme: 'DARK',
    artworkUrl: '/src/assets/images/theme_space_art_1795109338464.jpg',
    canvasBg: 'bg-[#090F1E]',
    surfaceBg: 'bg-[#121B33]',
    surfaceMutedBg: 'bg-[#1A2645]',
    borderColor: 'border-[#273862]',
    textPrimary: 'text-[#F3F6FF]',
    textSecondary: 'text-[#A3B6DB]',
    accentBg: 'bg-[#F5B027]',
    accentText: 'text-[#FCD34D]',
    accentRing: 'ring-[#38BDF8]/40',
    accentHex: '#F5B027',
    routeStrokeHex: '#3B5998',
    routeCompletedHex: '#38BDF8',
    vehicleLabel: 'Starway Rocket',
  },
  forest: {
    id: 'forest',
    name: 'Enchanted Forest',
    subtitle: 'Woodland fox, wise owl & lantern trails',
    isDark: false,
    mapColorScheme: 'LIGHT',
    artworkUrl: '/src/assets/images/theme_forest_art_1795109338186.jpg',
    canvasBg: 'bg-[#ECF4EC]',
    surfaceBg: 'bg-[#F9FCF8]',
    surfaceMutedBg: 'bg-[#DCEAD9]',
    borderColor: 'border-[#C2D8BE]',
    textPrimary: 'text-[#163020]',
    textSecondary: 'text-[#486653]',
    accentBg: 'bg-[#1F7A47]',
    accentText: 'text-[#1F7A47]',
    accentRing: 'ring-[#1F7A47]/30',
    accentHex: '#1F7A47',
    routeStrokeHex: '#52796F',
    routeCompletedHex: '#D97706',
    vehicleLabel: 'Woodland Carriage',
  },
  ocean: {
    id: 'ocean',
    name: 'Ocean & Pirate Cove',
    subtitle: 'Galleon ship, friendly whale & treasure',
    isDark: true,
    mapColorScheme: 'DARK',
    artworkUrl: '/src/assets/images/theme_ocean_art_1795109338217.jpg',
    canvasBg: 'bg-[#092136]',
    surfaceBg: 'bg-[#10304C]',
    surfaceMutedBg: 'bg-[#174063]',
    borderColor: 'border-[#245782]',
    textPrimary: 'text-[#F2F9FF]',
    textSecondary: 'text-[#A6CCE3]',
    accentBg: 'bg-[#F59E0B]',
    accentText: 'text-[#FBBF24]',
    accentRing: 'ring-[#F59E0B]/40',
    accentHex: '#F59E0B',
    routeStrokeHex: '#3B7EA1',
    routeCompletedHex: '#FBBF24',
    vehicleLabel: 'Starry Splash Galleon',
  },
  night: {
    id: 'night',
    name: 'Cozy Night Drive',
    subtitle: 'Low-glare amber HUD for evening rides',
    isDark: true,
    mapColorScheme: 'DARK',
    artworkUrl: '/src/assets/images/theme_night_art_1795109338244.jpg',
    canvasBg: 'bg-[#08080D]',
    surfaceBg: 'bg-[#11121A]',
    surfaceMutedBg: 'bg-[#191B26]',
    borderColor: 'border-[#272A3A]',
    textPrimary: 'text-[#EAD7B7]',
    textSecondary: 'text-[#9F917A]',
    accentBg: 'bg-[#D9822B]',
    accentText: 'text-[#E89B48]',
    accentRing: 'ring-[#D9822B]/35',
    accentHex: '#D9822B',
    routeStrokeHex: '#434963',
    routeCompletedHex: '#E89B48',
    vehicleLabel: 'Moonlit Wagon',
  },
  princess: {
    id: 'princess',
    name: 'Royal Princess',
    subtitle: 'Hilltop castle, royal carriage & garden roses',
    isDark: false,
    mapColorScheme: 'LIGHT',
    artworkUrl: '/src/assets/images/theme_princess_art_1795180736014.jpg',
    canvasBg: 'bg-[#FDF4F7]',
    surfaceBg: 'bg-[#FFFBFD]',
    surfaceMutedBg: 'bg-[#F8E5EE]',
    borderColor: 'border-[#E9C7D8]',
    textPrimary: 'text-[#3B1237]',
    textSecondary: 'text-[#734168]',
    accentBg: 'bg-[#B8296B]',
    accentText: 'text-[#B8296B]',
    accentRing: 'ring-[#B8296B]/30',
    accentHex: '#B8296B',
    routeStrokeHex: '#6D3B6E',
    routeCompletedHex: '#D97706',
    vehicleLabel: 'Royal Carriage',
  },
};

export const THEME_LIST: ThemeDefinition[] = [
  THEMES.atlas,
  THEMES.dino,
  THEMES.space,
  THEMES.forest,
  THEMES.ocean,
  THEMES.night,
  THEMES.princess,
];
