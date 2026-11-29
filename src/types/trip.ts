export type ThemeId = 'atlas' | 'dino' | 'space' | 'forest' | 'ocean' | 'night' | 'princess';

export type VehicleIconType =
  | 'theme'
  | 'sports_car'
  | 'pickup_truck'
  | 'minivan'
  | 'jeep'
  | 'custom';

export interface VehicleIconConfig {
  type: VehicleIconType;
  customImageUrl?: string;
}

export type MarkerCategory =
  | 'start'
  | 'dino'
  | 'snack'
  | 'scenic'
  | 'fuel'
  | 'castle'
  | 'rocket'
  | 'ocean'
  | 'destination';

export type FamilyRole = 'parent' | 'kid';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface TriviaQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface WaypointStop {
  id: string;
  order: number;
  dayNumber?: number;
  name: string;
  address: string;
  lat: number;
  lng: number;
  placeId?: string;
  markerCategory: MarkerCategory;
  customLabel: string;
  estimatedDurationFromPrevSeconds: number;
  estimatedDistanceFromPrevMeters: number;
  stopDurationMinutes?: number;
  storyTitle: string;
  storyBody: string;
  funFacts: string[];
  trivia: TriviaQuestion[];
  visited: boolean;
}

export interface FamilyMember {
  id: string;
  name: string;
  role: FamilyRole;
  favoriteVibe: string;
  color: string;
}

export type MilestoneTriggerType =
  | 'distance_percent'
  | 'miles_traveled'
  | 'minutes_remaining';

export type MilestoneScope = 'trip' | 'day' | 'daily';

export interface Milestone {
  id: string;
  title: string;
  description: string;
  triggerType: MilestoneTriggerType;
  thresholdValue: number;
  rewardBadge: string;
  scope?: MilestoneScope;
  dayNumber?: number;
  completedDays?: number[];
  celebratedDays?: number[];
  overriddenDays?: number[];
  unlocked: boolean;
  unlockedAt?: string;
  celebratedByKid: boolean;
  manuallyOverridden?: boolean;
}

export type SnackStatus = 'locked' | 'revealed' | 'claimed';

export interface MysterySnack {
  id: string;
  title: string;
  clue: string;
  category: 'crunchy' | 'sweet' | 'fruit' | 'drink' | 'treat';
  status: SnackStatus;
  revealedAt?: string;
}

export interface DjState {
  activeDjId: string;
  turnNote: string;
  lastChangedAt: string;
  turnDurationSeconds?: number;
  turnEndsAt?: string;
}

export type BingoImageKey =
  | 'yellow_car'
  | 'red_barn'
  | 'ocean_waves'
  | 'school_bus'
  | 'cow'
  | 'bridge'
  | 'camper_van'
  | 'tall_tree'
  | 'license_plate'
  | 'bird'
  | 'train'
  | 'motorcycle'
  | 'wind_turbine'
  | 'tunnel'
  | 'dog'
  | 'ice_cream'
  | 'fire_truck'
  | 'airplane'
  | 'rainbow'
  | 'tractor'
  | 'sailboat'
  | 'gas_pump'
  | 'deer'
  | 'donut'
  | 'water_tower'
  | 'restaurant';

export interface BingoItem {
  id: string;
  label: string;
  category: 'vehicle' | 'nature' | 'road' | 'animals' | 'fun';
  imageKey?: BingoImageKey;
  spotted: boolean;
}

export interface BingoBoard {
  gridSize: number;
  items: BingoItem[];
  ispyScore: number;
}

export interface LicensePlateBoard {
  spottedStates: string[];
}

export interface CurrentPosition {
  lat: number;
  lng: number;
  progressRatio: number; // 0 to 1 along route
  speedMph: number;
  updatedAt: string;
}

export interface RouteSummary {
  totalMeters: number;
  totalDurationSeconds: number;
  path: LatLngPoint[];
  stopsSignature?: string;
}

export interface DeviceProfile {
  id: string;
  name: string;
  theme: ThemeId;
  bingoSpottedIds: string[];
  bingoScore: number;
  spottedPlates: string[];
  triviaAnswers: Record<string, number>;
  lastActiveAt: string;
}

export interface TripRoom {
  tripId?: string;
  roomCode: string;
  kidAccessPin?: string;
  ownerUids?: string[];
  title: string;
  theme: ThemeId;
  vehicleIcon?: VehicleIconConfig;
  totalDays?: number;
  currentDay?: number;
  tripDate?: string;
  dayDates?: Record<string, string>;
  departureTime: string;
  trackingMode: 'gps' | 'preview';
  previewPlaying: boolean;
  previewSpeedMultiplier: number;
  currentPosition: CurrentPosition;
  routeSummary: RouteSummary;
  stops: WaypointStop[];
  family: FamilyMember[];
  milestones: Milestone[];
  snacks: MysterySnack[];
  dj: DjState;
  bingo: BingoBoard;
  licensePlates?: LicensePlateBoard;
  deviceProfiles?: DeviceProfile[];
  completed?: boolean;
  completedAt?: string;
  updatedAt: string;
}

export interface CloudTripRecord {
  tripId: string;
  room: TripRoom;
  ownerUids: string[];
  parentPinHash: string;
  createdByUid: string;
}

export interface UserProfileData {
  uid: string;
  displayName: string;
  email: string;
  preferredTheme: ThemeId;
  rememberedFamily: FamilyMember[];
  updatedAt: string;
}

export interface CelebrationEvent {
  id: string;
  type: 'snack_revealed' | 'dj_changed' | 'milestone_unlocked' | 'bingo_won' | 'plate_milestone' | 'trip_completed';
  title: string;
  subtitle: string;
  accentLabel?: string;
  createdAt: string;
}

export interface OfflineTripBundle {
  roomCode: string;
  tripId?: string;
  downloadedAt: string;
  bundleSizeBytes: number;
  tripSnapshot: TripRoom;
}

export interface PendingMutation {
  id: string;
  roomCode: string;
  tripId?: string;
  endpoint: string;
  method: 'POST' | 'PUT';
  body: Record<string, unknown>;
  requiresParentToken: boolean;
  createdAt: string;
}
