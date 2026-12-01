import { haversineMeters } from '../lib/routeMath.ts';
import { resolveNormalizedDates } from '../lib/tripDates.ts';
import type {
  BingoItem,
  DeviceProfile,
  FamilyMember,
  Milestone,
  MysterySnack,
  ThemeId,
  TripRoom,
  VehicleIconConfig,
} from '../types/trip.ts';

export const BINGO_CARD_POOL: Array<Omit<BingoItem, 'id' | 'spotted'>> = [
  { label: 'Yellow Car', category: 'vehicle', imageKey: 'yellow_car' },
  { label: 'Red Barn', category: 'road', imageKey: 'red_barn' },
  { label: 'Ocean Waves', category: 'nature', imageKey: 'ocean_waves' },
  { label: 'School Bus', category: 'vehicle', imageKey: 'school_bus' },
  { label: 'Cow or Horse', category: 'animals', imageKey: 'cow' },
  { label: 'Bridge Arch', category: 'road', imageKey: 'bridge' },
  { label: 'Camper Van', category: 'vehicle', imageKey: 'camper_van' },
  { label: 'Tall Tree', category: 'nature', imageKey: 'tall_tree' },
  { label: 'Out-of-State Plate', category: 'fun', imageKey: 'license_plate' },
  { label: 'Soaring Bird', category: 'animals', imageKey: 'bird' },
  { label: 'Train Crossing', category: 'road', imageKey: 'train' },
  { label: 'Motorcycle', category: 'vehicle', imageKey: 'motorcycle' },
  { label: 'Wind Turbine', category: 'nature', imageKey: 'wind_turbine' },
  { label: 'Tunnel', category: 'road', imageKey: 'tunnel' },
  { label: 'Dog in Window', category: 'animals', imageKey: 'dog' },
  { label: 'Water Tower', category: 'road', imageKey: 'water_tower' },
  { label: 'Ice Cream Sign', category: 'fun', imageKey: 'ice_cream' },
  { label: 'Fire Truck', category: 'vehicle', imageKey: 'fire_truck' },
  { label: 'Airplane', category: 'vehicle', imageKey: 'airplane' },
  { label: 'Rainbow', category: 'nature', imageKey: 'rainbow' },
  { label: 'Farm Tractor', category: 'vehicle', imageKey: 'tractor' },
  { label: 'Sailboat', category: 'vehicle', imageKey: 'sailboat' },
  { label: 'Gas Station', category: 'road', imageKey: 'gas_pump' },
  { label: 'Deer / Wildlife', category: 'animals', imageKey: 'deer' },
  { label: 'Donut Shop', category: 'fun', imageKey: 'donut' },
  { label: 'Restaurant', category: 'road', imageKey: 'restaurant' },
];

export const STARTER_BINGO_ITEMS: BingoItem[] = BINGO_CARD_POOL.slice(0, 16).map(
  (item, idx) => ({
    ...item,
    id: `b-${idx + 1}`,
    spotted: false,
  })
);

export function generateRandomBingoItems(previousLabels: string[] = []): BingoItem[] {
  const prevOrderKey = previousLabels.join('|');
  for (let attempt = 0; attempt < 4; attempt++) {
    const shuffled = [...BINGO_CARD_POOL];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const picked = shuffled.slice(0, 16);
    if (picked.map((p) => p.label).join('|') !== prevOrderKey || attempt === 3) {
      const stamp = Date.now().toString(36);
      return picked.map((item, idx) => ({
        ...item,
        id: `b-${stamp}-${idx + 1}`,
        spotted: false,
      }));
    }
  }
  return STARTER_BINGO_ITEMS.map((item) => ({ ...item, spotted: false }));
}

export interface CleanStopInput {
  name: string;
  address: string;
  lat: number;
  lng: number;
  placeId?: string;
}

export interface CleanTripOptions {
  roomCode: string;
  title: string;
  theme: ThemeId;
  startStop: CleanStopInput;
  endStop: CleanStopInput;
  family?: FamilyMember[];
  snacks?: MysterySnack[];
  bingoItems?: BingoItem[];
  milestones?: Milestone[];
  vehicleIcon?: VehicleIconConfig;
  totalDays?: number;
  tripDate?: string;
  dayDates?: Record<string, string>;
  deviceProfiles?: DeviceProfile[];
}

export function createCleanTripRoom(opts: CleanTripOptions): TripRoom {
  const now = new Date();
  const startLat = Number(opts.startStop.lat) || 37.7749;
  const startLng = Number(opts.startStop.lng) || -122.4194;
  const endLat = Number(opts.endStop.lat) || 36.6183;
  const endLng = Number(opts.endStop.lng) || -121.9016;

  const rawMeters = haversineMeters(
    { lat: startLat, lng: startLng },
    { lat: endLat, lng: endLng }
  );
  const estMeters = Math.max(1609, Math.round(rawMeters * 1.2));
  const estSeconds = Math.max(600, Math.round(estMeters / 24));

  const family: FamilyMember[] =
    opts.family && opts.family.length > 0
      ? opts.family
      : [
          {
            id: `fam-1-${Date.now()}`,
            name: 'Mom',
            role: 'parent',
            favoriteVibe: 'Road Trip Classics',
            color: '#C2592B',
          },
          {
            id: `fam-2-${Date.now()}`,
            name: 'Dad',
            role: 'parent',
            favoriteVibe: 'Acoustic & Rock',
            color: '#2563EB',
          },
        ];

  const milestones: Milestone[] =
    opts.milestones && opts.milestones.length > 0
      ? opts.milestones.map((m, idx) => ({
          ...m,
          id: m.id || `ms-${idx + 1}-${Date.now()}`,
          unlocked: false,
          unlockedAt: undefined,
          celebratedByKid: false,
          manuallyOverridden: false,
        }))
      : [
          {
            id: `ms-1-${Date.now()}`,
            title: 'Halfway Hero!',
            description: '50% of the entire road trip is behind us!',
            triggerType: 'distance_percent',
            thresholdValue: 50,
            rewardBadge: 'Halfway Star',
            unlocked: false,
            celebratedByKid: false,
          },
          {
            id: `ms-2-${Date.now()}`,
            title: '75% Adventure Master!',
            description: 'Three-quarters done—start spotting destination signs!',
            triggerType: 'distance_percent',
            thresholdValue: 75,
            rewardBadge: 'Trail Blazer',
            unlocked: false,
            celebratedByKid: false,
          },
          {
            id: `ms-3-${Date.now()}`,
            title: 'Final 15 Minutes Countdown!',
            description: 'Almost there! Time to tidy backpacks and shoes.',
            triggerType: 'minutes_remaining',
            thresholdValue: 15,
            rewardBadge: 'Arrival Crew',
            unlocked: false,
            celebratedByKid: false,
          },
        ];

  const snacks: MysterySnack[] =
    opts.snacks && opts.snacks.length > 0
      ? opts.snacks.map((s, idx) => ({
          ...s,
          id: `snk-${idx + 1}-${Date.now()}`,
          status: 'locked' as const,
          revealedAt: undefined,
        }))
      : [];

  const bingoItems: BingoItem[] =
    opts.bingoItems && opts.bingoItems.length > 0
      ? opts.bingoItems.map((b, idx) => ({
          ...b,
          id: `b-${idx + 1}-${Date.now()}`,
          spotted: false,
        }))
      : STARTER_BINGO_ITEMS.map((item) => ({ ...item, spotted: false }));

  const totalDays = Math.max(1, Math.min(30, Math.round(Number(opts.totalDays) || 1)));
  const normalizedDates = resolveNormalizedDates({
    tripDate: opts.tripDate,
    dayDates: opts.dayDates,
    totalDays,
  });

  return {
    roomCode: opts.roomCode.toUpperCase(),
    title: opts.title.trim() || `${opts.startStop.name} to ${opts.endStop.name}`,
    theme: opts.theme,
    vehicleIcon: opts.vehicleIcon || { type: 'theme' },
    totalDays,
    currentDay: 1,
    ...(normalizedDates.tripDate ? { tripDate: normalizedDates.tripDate } : {}),
    ...(Object.keys(normalizedDates.dayDates).length > 0
      ? { dayDates: normalizedDates.dayDates }
      : {}),
    departureTime: now.toISOString(),
    trackingMode: 'preview',
    previewPlaying: false,
    previewSpeedMultiplier: 8,
    currentPosition: {
      lat: startLat,
      lng: startLng,
      progressRatio: 0,
      speedMph: 0,
      updatedAt: now.toISOString(),
    },
    routeSummary: {
      totalMeters: estMeters,
      totalDurationSeconds: estSeconds,
      path: [
        { lat: startLat, lng: startLng },
        { lat: endLat, lng: endLng },
      ],
    },
    stops: [
      {
        id: `stop-start-${Date.now()}`,
        order: 0,
        dayNumber: 1,
        name: opts.startStop.name,
        address: opts.startStop.address || 'Starting Point',
        lat: startLat,
        lng: startLng,
        placeId: opts.startStop.placeId,
        markerCategory: 'start',
        customLabel: 'Start',
        estimatedDurationFromPrevSeconds: 0,
        estimatedDistanceFromPrevMeters: 0,
        stopDurationMinutes: 0,
        storyTitle: `Rolling Out of ${opts.startStop.name}!`,
        storyBody: `Adventure begins at ${opts.startStop.name}. Tap the map or add intermediate stops from the Management View anytime!`,
        funFacts: [],
        trivia: [],
        visited: true,
      },
      {
        id: `stop-end-${Date.now() + 1}`,
        order: 1,
        dayNumber: totalDays,
        name: opts.endStop.name,
        address: opts.endStop.address || 'Final Destination',
        lat: endLat,
        lng: endLng,
        placeId: opts.endStop.placeId,
        markerCategory: 'destination',
        customLabel: 'Destination',
        estimatedDurationFromPrevSeconds: estSeconds,
        estimatedDistanceFromPrevMeters: estMeters,
        stopDurationMinutes: 0,
        storyTitle: `Destination: ${opts.endStop.name}!`,
        storyBody: `We're headed to ${opts.endStop.name}! Watch the live progress bar and unlock milestones on the way.`,
        funFacts: [],
        trivia: [],
        visited: false,
      },
    ],
    family,
    milestones,
    snacks,
    dj: {
      activeDjId: family[0].id,
      turnNote: 'Play 3 favorite songs, then spin for the next DJ!',
      lastChangedAt: now.toISOString(),
      turnDurationSeconds: 600,
      turnEndsAt: new Date(now.getTime() + 600 * 1000).toISOString(),
    },
    bingo: {
      gridSize: 4,
      ispyScore: 0,
      items: bingoItems,
    },
    licensePlates: {
      spottedStates: [],
    },
    ...(opts.deviceProfiles && opts.deviceProfiles.length > 0
      ? { deviceProfiles: opts.deviceProfiles }
      : {}),
    updatedAt: now.toISOString(),
  };
}

export function createSeedTripRoom(
  roomCode = 'DINO42',
  title = 'Pacific Coast Dino & Redwood Quest'
): TripRoom {
  const now = new Date();
  const departureTime = new Date(now.getTime() - 25 * 60 * 1000).toISOString();

  // Sample realistic route coordinates along CA-1 from San Francisco to Monterey
  const samplePath = [
    { lat: 37.7749, lng: -122.4194 },
    { lat: 37.6547, lng: -122.4871 },
    { lat: 37.4636, lng: -122.4286 },
    { lat: 37.2564, lng: -122.4112 },
    { lat: 37.1716, lng: -122.2225 },
    { lat: 36.9741, lng: -122.0308 },
    { lat: 36.8007, lng: -121.7868 },
    { lat: 36.6183, lng: -121.9016 },
  ];

  return {
    roomCode: roomCode.toUpperCase(),
    title,
    theme: 'dino',
    vehicleIcon: { type: 'theme' },
    totalDays: 1,
    currentDay: 1,
    departureTime,
    trackingMode: 'preview',
    previewPlaying: false,
    previewSpeedMultiplier: 8,
    currentPosition: {
      lat: 37.6547,
      lng: -122.4871,
      progressRatio: 0.18,
      speedMph: 55,
      updatedAt: now.toISOString(),
    },
    routeSummary: {
      totalMeters: 192000, // ~119 miles
      totalDurationSeconds: 8700, // 2h 25m
      path: samplePath,
    },
    stops: [
      {
        id: 'stop-1',
        order: 0,
        name: 'Golden Gate Launchpad',
        address: 'San Francisco, CA',
        lat: 37.7749,
        lng: -122.4194,
        markerCategory: 'start',
        customLabel: 'Home Base',
        estimatedDurationFromPrevSeconds: 0,
        estimatedDistanceFromPrevMeters: 0,
        stopDurationMinutes: 0,
        storyTitle: 'Rolling Out of San Francisco!',
        storyBody:
          'We packed our backpacks, snacks, and road trip playlists to head south along the dramatic Pacific coastline. Watch out for fog rolling over the cliffs!',
        funFacts: [
          'The Golden Gate Bridge uses enough steel cable wire to circle the Earth 3 times.',
          'Sea lions love sunbathing on Pier 39 right before we leave town.',
        ],
        trivia: [
          {
            id: 'q-1',
            question: 'What official color is the Golden Gate Bridge painted?',
            options: ['Fire Engine Red', 'International Orange', 'Sunset Gold'],
            correctIndex: 1,
            explanation:
              'It is painted International Orange so ships can spot it clearly through coastal fog!',
          },
        ],
        visited: true,
      },
      {
        id: 'stop-2',
        order: 1,
        name: 'Half Moon Bay Tidepools',
        address: 'Half Moon Bay, CA',
        lat: 37.4636,
        lng: -122.4286,
        markerCategory: 'ocean',
        customLabel: 'Tidepool Snack Stop',
        estimatedDurationFromPrevSeconds: 2400,
        estimatedDistanceFromPrevMeters: 46000,
        stopDurationMinutes: 15,
        storyTitle: 'Crabs, Starfish & Coastal Breezes',
        storyBody:
          'At low tide, rocky pockets along the shore turn into miniature aquariums full of sea stars, hermit crabs, and emerald sea anemones.',
        funFacts: [
          'Some sea stars can regrow an entire arm if they lose one.',
          'Half Moon Bay is famous for giant pumpkins weighing over 2,000 pounds every autumn.',
        ],
        trivia: [
          {
            id: 'q-2',
            question: 'How many hearts does a coastal giant Pacific octopus have?',
            options: ['1 heart', '3 hearts', '5 hearts'],
            correctIndex: 1,
            explanation:
              'Octopuses have three hearts—two pump blood to the gills and one pumps it to the body!',
          },
        ],
        visited: false,
      },
      {
        id: 'stop-3',
        order: 2,
        name: 'Redwood Dino Grove',
        address: 'Big Basin & Santa Cruz Mountains, CA',
        lat: 37.1716,
        lng: -122.2225,
        markerCategory: 'dino',
        customLabel: 'Giant Redwood Forest',
        estimatedDurationFromPrevSeconds: 2700,
        estimatedDistanceFromPrevMeters: 52000,
        stopDurationMinutes: 15,
        storyTitle: 'Trees Older Than Legends',
        storyBody:
          'Coast redwoods look just like the towering prehistoric forests that dinosaurs walked through millions of years ago. Look straight up to find the treetops!',
        funFacts: [
          'Coast redwoods are the tallest living trees on Earth, reaching over 350 feet high.',
          'Redwood bark can be a foot thick to protect the tree from wildfires.',
        ],
        trivia: [
          {
            id: 'q-3',
            question: 'How long can a coast redwood tree live?',
            options: ['About 150 years', 'About 500 years', 'Over 2,000 years'],
            correctIndex: 2,
            explanation:
              'Many giant redwoods alive today started growing over 2,000 years ago!',
          },
        ],
        visited: false,
      },
      {
        id: 'stop-4',
        order: 3,
        name: 'Santa Cruz Boardwalk Cove',
        address: 'Santa Cruz, CA',
        lat: 36.9741,
        lng: -122.0308,
        markerCategory: 'snack',
        customLabel: 'Boardwalk Stretch',
        estimatedDurationFromPrevSeconds: 1800,
        estimatedDistanceFromPrevMeters: 36000,
        stopDurationMinutes: 15,
        storyTitle: 'Carousel Bells & Ocean Waves',
        storyBody:
          'A quick stretch by the wooden roller coaster and classic carousel before our final coastal sweep into Monterey Bay.',
        funFacts: [
          'The Giant Dipper wooden coaster has been thrilling families since 1924.',
          'You can often hear barking sea lions right underneath the Santa Cruz Wharf.',
        ],
        trivia: [
          {
            id: 'q-4',
            question: 'Which ocean are we driving beside along Highway 1?',
            options: ['Atlantic Ocean', 'Pacific Ocean', 'Indian Ocean'],
            correctIndex: 1,
            explanation:
              'California sits right on the Pacific Ocean—the largest and deepest ocean on Earth!',
          },
        ],
        visited: false,
      },
      {
        id: 'stop-5',
        order: 4,
        name: 'Monterey Bay Aquarium',
        address: '886 Cannery Row, Monterey, CA',
        lat: 36.6183,
        lng: -121.9016,
        markerCategory: 'destination',
        customLabel: 'Grand Finale!',
        estimatedDurationFromPrevSeconds: 1800,
        estimatedDistanceFromPrevMeters: 58000,
        stopDurationMinutes: 0,
        storyTitle: 'Welcome to the Deep Sea Kelp Forest!',
        storyBody:
          'We made it! Inside awaits a three-story underwater kelp forest, playful sea otters floating on their backs, and glowing deep-sea jellyfish.',
        funFacts: [
          'Sea otters hold paws while they sleep so they do not drift apart in the waves.',
          'The Open Sea tank holds 1.2 million gallons of ocean water.',
        ],
        trivia: [
          {
            id: 'q-5',
            question: 'Why do sea otters wrap themselves in kelp before sleeping?',
            options: [
              'To stay warm like a blanket',
              'As an anchor so waves do not carry them away',
              'To hide from seagulls',
            ],
            correctIndex: 1,
            explanation:
              'Kelp acts like a natural sea-anchor keeping sleeping otters safe in one spot!',
          },
        ],
        visited: false,
      },
    ],
    family: [
      {
        id: 'fam-1',
        name: 'Mom',
        role: 'parent',
        favoriteVibe: '90s Road Anthems',
        color: '#E59824',
      },
      {
        id: 'fam-2',
        name: 'Dad',
        role: 'parent',
        favoriteVibe: 'Classic Rock & Acoustic',
        color: '#38BDF8',
      },
      {
        id: 'fam-3',
        name: 'Leo',
        role: 'kid',
        favoriteVibe: 'Dino Stomp & Movie Soundtracks',
        color: '#34D399',
      },
      {
        id: 'fam-4',
        name: 'Maya',
        role: 'kid',
        favoriteVibe: 'Pop Sing-Along Hits',
        color: '#FB7185',
      },
    ],
    milestones: [
      {
        id: 'ms-1',
        title: 'First 25 Miles Conquered!',
        description: 'We cleared city traffic and hit the open coastal highway.',
        triggerType: 'miles_traveled',
        thresholdValue: 25,
        rewardBadge: 'Highway Explorer',
        unlocked: false,
        celebratedByKid: false,
      },
      {
        id: 'ms-2',
        title: 'Halfway Hero!',
        description: '50% of the entire road trip is behind us!',
        triggerType: 'distance_percent',
        thresholdValue: 50,
        rewardBadge: 'Halfway Star',
        unlocked: false,
        celebratedByKid: false,
      },
      {
        id: 'ms-3',
        title: '75% Adventure Master!',
        description: 'Three-quarters done—start spotting destination signs!',
        triggerType: 'distance_percent',
        thresholdValue: 75,
        rewardBadge: 'Trail Blazer',
        unlocked: false,
        celebratedByKid: false,
      },
      {
        id: 'ms-4',
        title: 'Final 20 Minutes Countdown!',
        description: 'Almost there! Time to tidy backpacks and shoes.',
        triggerType: 'minutes_remaining',
        thresholdValue: 20,
        rewardBadge: 'Arrival Crew',
        unlocked: false,
        celebratedByKid: false,
      },
    ],
    snacks: [
      {
        id: 'snk-1',
        title: 'Cheddar Dino Crackers & Apple Slices',
        clue: 'Golden, crunchy, and shaped like prehistoric creatures!',
        category: 'crunchy',
        status: 'locked',
      },
      {
        id: 'snk-2',
        title: 'Berry Blast Fruit Leather Twists',
        clue: 'Sweet, chewy, and packed in bright red wrappers!',
        category: 'fruit',
        status: 'locked',
      },
      {
        id: 'snk-3',
        title: 'Chocolate Chip Trail Mix Cups',
        clue: 'Has tiny sweet chips hiding among pretzels and almonds!',
        category: 'treat',
        status: 'locked',
      },
    ],
    dj: {
      activeDjId: 'fam-3',
      turnNote: 'Play 3 favorite songs, then spin for the next DJ!',
      lastChangedAt: now.toISOString(),
      turnDurationSeconds: 600,
      turnEndsAt: new Date(now.getTime() + 600 * 1000).toISOString(),
    },
    bingo: {
      gridSize: 4,
      ispyScore: 2,
      items: [
        { id: 'b-1', label: 'Yellow Car', category: 'vehicle', imageKey: 'yellow_car', spotted: false },
        { id: 'b-2', label: 'Red Barn', category: 'road', imageKey: 'red_barn', spotted: false },
        { id: 'b-3', label: 'Ocean Waves', category: 'nature', imageKey: 'ocean_waves', spotted: true },
        { id: 'b-4', label: 'School Bus', category: 'vehicle', imageKey: 'school_bus', spotted: false },
        { id: 'b-5', label: 'Cow or Horse', category: 'animals', imageKey: 'cow', spotted: false },
        { id: 'b-6', label: 'Bridge Arch', category: 'road', imageKey: 'bridge', spotted: true },
        { id: 'b-7', label: 'Camper Van', category: 'vehicle', imageKey: 'camper_van', spotted: false },
        { id: 'b-8', label: 'Tall Redwood', category: 'nature', imageKey: 'tall_tree', spotted: false },
        { id: 'b-9', label: 'Out-of-State Plate', category: 'fun', imageKey: 'license_plate', spotted: false },
        { id: 'b-10', label: 'Hawk or Pelicans', category: 'animals', imageKey: 'bird', spotted: false },
        { id: 'b-11', label: 'Train Crossing', category: 'road', imageKey: 'train', spotted: false },
        { id: 'b-12', label: 'Motorcycle', category: 'vehicle', imageKey: 'motorcycle', spotted: false },
        { id: 'b-13', label: 'Wind Turbine', category: 'nature', imageKey: 'wind_turbine', spotted: false },
        { id: 'b-14', label: 'Tunnel', category: 'road', imageKey: 'tunnel', spotted: false },
        { id: 'b-15', label: 'Dog in Window', category: 'animals', imageKey: 'dog', spotted: false },
        { id: 'b-16', label: 'Ice Cream Sign', category: 'fun', imageKey: 'ice_cream', spotted: false },
      ],
    },
    licensePlates: {
      spottedStates: ['CA'],
    },
    updatedAt: now.toISOString(),
  };
}
