import React, { useState } from 'react';
import {
  ArrowRight,
  Cloud,
  CloudDownload,
  Navigation,
  Plus,
  Printer,
  Shield,
  Smartphone,
  Tablet,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { THEME_LIST, THEMES } from '../data/themes';
import { joinRoomWithCodeAndPin } from '../lib/api';
import { formatFirestoreErrorForUser } from '../lib/firebase';
import {
  fetchTripById,
  normalizePin,
  normalizeRoomCode,
  SAMPLE_DINO_CODE,
  SAMPLE_DINO_KID_PIN,
  SAMPLE_DINO_PARENT_PIN,
} from '../lib/firestoreTrips';
import {
  deleteOfflineBundle,
  formatBytes,
  listOfflineBundles,
  saveOfflineBundle,
} from '../lib/offline';
import { exportTripToPdf } from '../lib/tripPdf';
import type { SavedConnectedTrip } from '../lib/sessionPersistence';
import type { RoadQuestAccountController } from '../lib/useRoadQuestAccount';
import type { OfflineTripBundle } from '../types/trip';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PWAInstallButton } from './PWAInstallButton';
import {
  ThemeArtworkCard,
  ThemeMascotCluster,
  TripVehicleIllustration,
} from './ThemeArt';

interface LandingPageProps {
  isOnline: boolean;
  account: RoadQuestAccountController;
  offlineTrips: OfflineTripBundle[];
  onRefreshOfflineTrips: (next: OfflineTripBundle[]) => void;
  connectedTrips: SavedConnectedTrip[];
  onRemoveConnectedTrip: (roomCodeOrTripId: string) => void;
  onStartCreateTrip: () => void;
  onOpenAppHub: () => void;
  onJoinRoom: (
    opts: {
      roomCode?: string;
      kidPin?: string;
      tripId?: string;
      parentToken?: string;
    },
    mode: 'tablet' | 'parent'
  ) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  isOnline,
  account,
  offlineTrips,
  onRefreshOfflineTrips,
  connectedTrips,
  onRemoveConnectedTrip,
  onStartCreateTrip,
  onOpenAppHub,
  onJoinRoom,
}) => {
  const [joinCode, setJoinCode] = useState(SAMPLE_DINO_CODE);
  const [joinPin, setJoinPin] = useState(SAMPLE_DINO_KID_PIN);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joiningMode, setJoiningMode] = useState<'tablet' | 'parent' | null>(null);
  const [pdfBusyRoom, setPdfBusyRoom] = useState<string | null>(null);

  const handleJoinSubmit = async (targetMode: 'tablet' | 'parent') => {
    setJoinError(null);
    const code = normalizeRoomCode(joinCode);
    const pin = normalizePin(joinPin);
    if (code.length < 3) {
      setJoinError('Enter a valid Trip Code.');
      return;
    }
    if (pin.length < 4) {
      setJoinError('Enter the 4+ character Kid Trip Access PIN.');
      return;
    }

    if (!isOnline) {
      const offlineMatch = offlineTrips.find(
        (b) => b.roomCode.toUpperCase() === code
      );
      if (!offlineMatch) {
        setJoinError('You are offline and this trip is not downloaded yet.');
        return;
      }
      onJoinRoom(
        { roomCode: code, kidPin: pin, tripId: offlineMatch.tripId },
        targetMode
      );
      return;
    }

    setJoiningMode(targetMode);
    try {
      const record = await joinRoomWithCodeAndPin(code, pin);
      onJoinRoom(
        { roomCode: record.room.roomCode, kidPin: pin, tripId: record.tripId },
        targetMode
      );
    } catch (err) {
      setJoinError(
        formatFirestoreErrorForUser(
          err,
          'Could not find a trip matching that Trip Code and Trip PIN.'
        )
      );
    } finally {
      setJoiningMode(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F3EA] text-[#17253B] flex flex-col">
      {/* Clean 3-Zone Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#DFD5C0] bg-[#FFFDF8]/95 backdrop-blur-md px-4 sm:px-6 py-3 pt-safe">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <a
            href="#get-started"
            className="flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <img
              src="/pwa-192x192.png"
              alt="RoadQuest"
              className="w-8 h-8 object-contain shrink-0"
            />
            <span className="font-display text-xl font-bold tracking-tight">
              RoadQuest
            </span>
          </a>

          <nav
            aria-label="Landing sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#526075]"
          >
            <a href="#get-started" className="hover:text-[#17253B] whitespace-nowrap shrink-0">
              Get Started
            </a>
            <a href="#sample-trip" className="hover:text-[#17253B] whitespace-nowrap shrink-0">
              Sample Trip
            </a>
            <a href="#how-it-works" className="hover:text-[#17253B] whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#themes" className="hover:text-[#17253B] whitespace-nowrap shrink-0">
              Kid Themes
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton className="bg-[#EFE8D8] text-[#17253B] hover:bg-[#E4DAC4]" />
            {account.isSignedIn ? (
              <button
                type="button"
                onClick={onOpenAppHub}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#C2592B] text-white text-sm font-semibold hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
              >
                <span>Open My Trips</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartCreateTrip}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#C2592B] text-white text-sm font-semibold hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Create First Trip
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-12 space-y-12 sm:space-y-16">
        {!isOnline && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-start sm:items-center gap-3 text-sm text-amber-950">
            <WifiOff className="w-5 h-5 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              You are currently offline. Open any pre-downloaded trip below—maps,
              GPS progress, destination stories, trivia, and bingo keep working.
            </span>
          </div>
        )}

        {/* SAVED CONNECTED TRIPS ON THIS DEVICE (1-tap kid reconnect without re-entering PIN) */}
        {connectedTrips.length > 0 && (
          <section
            id="connected-trips"
            className="rounded-3xl border-2 border-[#C2592B]/30 bg-[#FFFDF8] p-5 sm:p-6 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Tablet className="w-5 h-5 text-[#C2592B] shrink-0" />
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold">
                    Connected Trips on This Device
                  </h2>
                  <p className="text-xs text-[#526075]">
                    Remembered automatically so kids can jump right back in without re-entering the Trip Code or PIN.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {connectedTrips.map((saved) => {
                const th = THEMES[saved.theme] || THEMES.dino;
                const offlineMatch = offlineTrips.find(
                  (b) => b.roomCode.toUpperCase() === saved.roomCode.toUpperCase()
                );
                const launchSaved = (targetMode: 'tablet' | 'parent') => {
                  const tripId = saved.tripId || offlineMatch?.tripId || undefined;
                  const kidPin =
                    saved.kidPin || offlineMatch?.tripSnapshot.kidAccessPin || undefined;
                  if (!tripId && !kidPin && !offlineMatch) {
                    setJoinCode(saved.roomCode);
                    setJoinPin('');
                    setJoinError(
                      `Enter the Kid Trip PIN for ${saved.roomCode} below to reconnect.`
                    );
                    return;
                  }
                  onJoinRoom(
                    {
                      roomCode: saved.roomCode,
                      tripId,
                      kidPin,
                    },
                    targetMode
                  );
                };

                return (
                  <div
                    key={saved.roomCode}
                    className="rounded-2xl border border-[#DFD5C0] bg-[#F7F3EA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <TripVehicleIllustration
                        theme={saved.theme}
                        vehicleIcon={
                          saved.vehicleIcon || offlineMatch?.tripSnapshot.vehicleIcon
                        }
                        className="w-11 h-11 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-mono-tabular text-[#526075] flex flex-wrap items-center gap-x-1.5">
                          <span className="font-bold text-[#C2592B]">
                            Trip {saved.roomCode}
                          </span>
                          <span>· {th.name}</span>
                          {offlineMatch && (
                            <span className="text-emerald-700 font-semibold">
                              · Offline Ready
                            </span>
                          )}
                          {(saved.completed || offlineMatch?.tripSnapshot.completed) && (
                            <span className="text-emerald-800 font-bold">
                              · Completed
                            </span>
                          )}
                        </div>
                        <div className="font-display font-bold text-base truncate">
                          {saved.title}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => launchSaved('tablet')}
                        className="flex-1 sm:flex-initial min-h-[44px] px-3.5 rounded-xl bg-[#17253B] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95"
                      >
                        <Tablet className="w-3.5 h-3.5 shrink-0" />
                        <span>Trip</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => launchSaved('parent')}
                        className="min-h-[44px] px-3 rounded-xl border border-[#DFD5C0] bg-white text-[#17253B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#FFFDF8]"
                      >
                        <Shield className="w-3.5 h-3.5 text-[#C2592B] shrink-0" />
                        <span>Management</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveConnectedTrip(saved.roomCode)}
                        aria-label={`Forget saved trip ${saved.roomCode}`}
                        title="Remove from remembered trips on this device"
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-[#DFD5C0] bg-white text-[#526075] hover:text-rose-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* HERO + GET STARTED + FEATURED SAMPLE TRIP */}
        <section
          id="get-started"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch"
        >
          {/* Left: Hero Proposition + Get Started Actions + Kid Join */}
          <div className="lg:col-span-7 flex flex-col justify-between rounded-3xl border border-[#DFD5C0] bg-[#FFFDF8] p-5 sm:p-8 shadow-sm">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#C2592B]">
                <span>Live Trip View</span>
                <span aria-hidden="true">·</span>
                <span>Management View</span>
                <span aria-hidden="true">·</span>
                <span>Offline Ready</span>
              </div>

              <h1
                className="font-display font-bold leading-[1.12] tracking-tight text-balance"
                style={{ fontSize: 'clamp(2rem, 4vw, 3.25rem)' }}
              >
                Turn every mile into an interactive family road adventure.
              </h1>

              <p className="text-sm sm:text-base text-[#526075] leading-relaxed max-w-2xl">
                Mount a full-screen tablet in the backseat with live map progress,
                per-stop ETAs, customizable car icons, destination stories, and
                games—while parents manage multi-day stops, DJ turns, and
                surprise snacks from their phone.
              </p>

              {/* Dedicated Get Started Action Block */}
              <div className="pt-2 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-[#526075]">
                  Get Started
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={onStartCreateTrip}
                    className="min-h-[48px] px-5 py-3 rounded-xl bg-[#C2592B] hover:opacity-95 text-white text-sm sm:text-base font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shadow-xs"
                  >
                    <Plus className="w-5 h-5 shrink-0" />
                    <span>Create My First Trip</span>
                  </button>

                  {account.isSignedIn ? (
                    <button
                      type="button"
                      onClick={onOpenAppHub}
                      className="min-h-[48px] px-5 py-3 rounded-xl border border-[#DFD5C0] bg-white hover:bg-[#F7F3EA] text-[#17253B] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Cloud className="w-4 h-4 text-[#C2592B]" />
                      <span>Open My Saved Trips</span>
                    </button>
                  ) : (
                    <GoogleSignInButton
                      onClick={() => void account.signIn()}
                      disabled={account.signingIn || !isOnline}
                      label={account.signingIn ? 'Signing in...' : 'Sign in with Google'}
                      className="min-h-[48px] w-full sm:w-auto justify-center"
                    />
                  )}
                </div>

                {account.accountError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 flex items-center justify-between gap-2">
                    <span>{account.accountError}</span>
                    <button
                      type="button"
                      onClick={account.clearAccountError}
                      className="underline cursor-pointer shrink-0"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                <p className="text-xs text-[#526075]">
                  Sign in with Google to see your saved trips, claim shared family
                  trips, and copy snacks or bingo between adventures—or create a
                  trip right away without an account.
                </p>
              </div>
            </div>

            {/* Quick Kid / Family Trip Code Join */}
            <div className="mt-7 pt-6 border-t border-[#DFD5C0] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#17253B]">
                  Already Have a Trip Code?
                </span>
                <span className="text-[11px] text-[#526075]">
                  Kids join without a Google login
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-[#526075] mb-1">
                    Trip Code
                  </label>
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setJoinCode(val);
                      if (val.trim() === SAMPLE_DINO_CODE && !joinPin) {
                        setJoinPin(SAMPLE_DINO_KID_PIN);
                      } else if (
                        val.trim() !== SAMPLE_DINO_CODE &&
                        joinPin === SAMPLE_DINO_KID_PIN
                      ) {
                        setJoinPin('');
                      }
                      setJoinError(null);
                    }}
                    placeholder="DINO42"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white font-mono-tabular text-base font-bold uppercase focus:outline-none focus:ring-2 focus:ring-[#C2592B]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-[#526075] mb-1">
                    Kid Trip PIN
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={joinPin}
                    onChange={(e) => {
                      setJoinPin(e.target.value);
                      setJoinError(null);
                    }}
                    placeholder="0000"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white font-mono-tabular text-base font-bold focus:outline-none focus:ring-2 focus:ring-[#C2592B]"
                  />
                </div>
                <div className="sm:col-span-5 grid grid-cols-2 gap-2 items-end">
                  <button
                    type="button"
                    disabled={joiningMode !== null}
                    onClick={() => void handleJoinSubmit('tablet')}
                    className="min-h-[48px] px-3 rounded-xl bg-[#17253B] text-white text-sm font-semibold flex items-center justify-center gap-1.5 hover:opacity-95 cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    <Tablet className="w-4 h-4 shrink-0" />
                    <span>{joiningMode === 'tablet' ? 'Opening...' : 'Trip'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={joiningMode !== null}
                    onClick={() => void handleJoinSubmit('parent')}
                    className="min-h-[48px] px-3 rounded-xl border border-[#DFD5C0] bg-white text-[#17253B] hover:bg-[#F7F3EA] text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    <Shield className="w-4 h-4 text-[#C2592B] shrink-0" />
                    <span>{joiningMode === 'parent' ? 'Opening...' : 'Management'}</span>
                  </button>
                </div>
              </div>

              {joinError && (
                <p className="text-xs font-semibold text-rose-600">{joinError}</p>
              )}
            </div>
          </div>

          {/* Right: Interactive Sample Trip Showcase */}
          <div
            id="sample-trip"
            className="lg:col-span-5 rounded-3xl border border-[#DFD5C0] bg-[#FFFDF8] p-5 sm:p-7 shadow-sm flex flex-col justify-between gap-5"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#C2592B]">
                  Try the Live Sample Trip
                </span>
                <span className="font-mono-tabular text-xs font-bold text-[#526075]">
                  Code {SAMPLE_DINO_CODE}
                </span>
              </div>

              <ThemeArtworkCard
                theme="dino"
                className="w-full h-44 sm:h-52"
                alt="Dinosaurs theme illustration for Pacific Coast sample trip"
              />

              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold leading-snug">
                    Pacific Coast Dino &amp; Redwood Quest
                  </h2>
                  <p className="text-xs sm:text-sm text-[#526075] mt-1.5 leading-relaxed">
                    5 scenic coastal stops from San Francisco to Monterey Bay with
                    destination stories, interactive kid trivia, 4 milestone badges,
                    and mystery snacks ready to test.
                  </p>
                </div>
                <TripVehicleIllustration
                  theme="dino"
                  className="w-12 h-12 shrink-0"
                />
              </div>

              <div className="rounded-2xl border border-[#DFD5C0] bg-[#F7F3EA] px-3.5 py-2.5 text-xs text-[#526075] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Kid PIN:{' '}
                  <strong className="font-mono-tabular text-[#17253B]">
                    {SAMPLE_DINO_KID_PIN}
                  </strong>
                </span>
                <span>
                  Management PIN:{' '}
                  <strong className="font-mono-tabular text-[#17253B]">
                    {SAMPLE_DINO_PARENT_PIN}
                  </strong>
                </span>
                <span>Preview Drive Ready</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  onJoinRoom(
                    {
                      roomCode: SAMPLE_DINO_CODE,
                      kidPin: SAMPLE_DINO_KID_PIN,
                    },
                    'tablet'
                  )
                }
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#17253B] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer hover:opacity-95"
              >
                <Tablet className="w-4 h-4 shrink-0" />
                <span>Sample Trip</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onJoinRoom(
                    {
                      roomCode: SAMPLE_DINO_CODE,
                      kidPin: SAMPLE_DINO_KID_PIN,
                    },
                    'parent'
                  )
                }
                className="w-full min-h-[48px] px-4 rounded-xl border border-[#DFD5C0] bg-white text-[#17253B] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer hover:bg-[#F7F3EA]"
              >
                <Shield className="w-4 h-4 text-[#C2592B] shrink-0" />
                <span>Sample Management</span>
              </button>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS (Asymmetric Capability Layout) */}
        <section id="how-it-works" className="space-y-5">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              Built for Both Seats in the Car
            </h2>
            <p className="text-sm text-[#526075] mt-1">
              One shared trip updates live across the backseat tablet and parent smartphones.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 rounded-3xl border border-[#DFD5C0] bg-[#FFFDF8] p-5 sm:p-7 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="font-mono-tabular text-xs font-bold text-[#C2592B]">
                    01. Live Trip View Display
                  </div>
                  <h3 className="font-display text-xl font-bold mt-1">
                    &ldquo;Are we there yet?&rdquo; answered visually at a glance.
                  </h3>
                  <p className="text-sm text-[#526075] mt-2 leading-relaxed">
                    Kids watch their chosen car—sports car, pickup truck, minivan,
                    jeep, or a custom family photo—move along the route with live
                    stop ETAs, day-by-day map filters on multi-day trips, spin-the-wheel
                    Car DJ turns, Picture Bingo, and US License Plate Hunt. Screen
                    Wake Lock keeps the screen lit while riding.
                  </p>
                </div>
                <Tablet className="w-8 h-8 text-[#C2592B] shrink-0 hidden sm:block" />
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#DFD5C0] text-xs font-semibold text-[#17253B]">
                <span className="inline-flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-[#C2592B]" />
                  Live GPS or Route Preview
                </span>
                <span>Single &amp; Multi-Day Maps</span>
                <span>Picture Bingo + 51 Plates</span>
              </div>
            </div>

            <div className="rounded-3xl border border-[#DFD5C0] bg-[#FFFDF8] p-5 sm:p-7 flex flex-col justify-between gap-4">
              <div>
                <div className="font-mono-tabular text-xs font-bold text-[#C2592B]">
                  02. Front-Seat Management View
                </div>
                <h3 className="font-display text-xl font-bold mt-1">
                  Co-pilot tools behind a Management PIN.
                </h3>
                <p className="text-sm text-[#526075] mt-2 leading-relaxed">
                  Add stops, launch all-stop turn-by-turn directions in Google Maps,
                  edit or generate destination stories and trivia, unlock mystery snacks,
                  and set daily or trip-wide milestones right from your phone.
                </p>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-[#DFD5C0] text-xs font-semibold text-[#17253B]">
                <Smartphone className="w-4 h-4 text-[#C2592B]" />
                <span>QR pairing + Co-parent cloud sync</span>
              </div>
            </div>
          </div>
        </section>

        {/* SEVEN SWITCHABLE KID THEMES */}
        <section id="themes" className="space-y-5">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              Seven Switchable Trip Themes
            </h2>
            <p className="text-sm text-[#526075] mt-1">
              Kids can switch worlds anytime from the backseat without losing route progress.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {THEME_LIST.map((themeItem) => (
              <div
                key={themeItem.id}
                className="rounded-2xl border border-[#DFD5C0] bg-[#FFFDF8] p-4 flex flex-col justify-between gap-3"
              >
                <ThemeArtworkCard
                  theme={themeItem.id}
                  className="w-full h-36"
                  alt={themeItem.name}
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-base truncate">
                      {themeItem.name}
                    </h3>
                    <p className="text-xs text-[#526075] truncate">
                      {themeItem.subtitle}
                    </p>
                  </div>
                  <ThemeMascotCluster theme={themeItem.id} />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* OFFLINE SAVED TRIPS (if any are cached locally on this device) */}
        {offlineTrips.length > 0 && (
          <section
            id="offline"
            className="rounded-3xl border border-[#DFD5C0] bg-[#FFFDF8] p-5 sm:p-7 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <CloudDownload className="w-5 h-5 text-[#C2592B] shrink-0" />
              <div>
                <h2 className="font-display text-xl font-bold">
                  Saved Offline Trips on This Device
                </h2>
                <p className="text-xs text-[#526075]">
                  Ready to open immediately even without cell signal.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {offlineTrips.map((bundle) => {
                const th = THEMES[bundle.tripSnapshot.theme];
                return (
                  <div
                    key={bundle.roomCode}
                    className="rounded-2xl border border-[#DFD5C0] bg-[#F7F3EA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-mono-tabular text-[#526075] flex flex-wrap items-center gap-x-1.5">
                        <span>
                          Trip {bundle.roomCode} · {formatBytes(bundle.bundleSizeBytes)} · {th.name}
                        </span>
                        {bundle.tripSnapshot.completed && (
                          <span className="text-emerald-800 font-bold">
                            · Completed
                          </span>
                        )}
                      </div>
                      <div className="font-display font-bold text-base truncate">
                        {bundle.tripSnapshot.title}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={pdfBusyRoom === bundle.roomCode}
                        onClick={() => {
                          setPdfBusyRoom(bundle.roomCode);
                          void (async () => {
                            let latestRoom = bundle.tripSnapshot;
                            const targetTripId =
                              bundle.tripId || bundle.tripSnapshot.tripId;
                            if (isOnline && targetTripId) {
                              try {
                                const fresh = await fetchTripById(targetTripId);
                                latestRoom = fresh.room;
                                await saveOfflineBundle(latestRoom);
                                onRefreshOfflineTrips(await listOfflineBundles());
                              } catch {
                                // Keep cached snapshot when unavailable
                              }
                            }
                            await exportTripToPdf(latestRoom);
                          })().finally(() => setPdfBusyRoom(null));
                        }}
                        className="min-h-[44px] px-3 rounded-xl border border-[#DFD5C0] bg-white text-[#17253B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>{pdfBusyRoom === bundle.roomCode ? '...' : 'PDF'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onJoinRoom(
                            {
                              roomCode: bundle.roomCode,
                              tripId: bundle.tripId || bundle.tripSnapshot.tripId,
                              kidPin: bundle.tripSnapshot.kidAccessPin,
                            },
                            'tablet'
                          )
                        }
                        className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl bg-[#17253B] text-white text-xs font-semibold cursor-pointer"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteOfflineBundle(bundle.roomCode).then(() =>
                            listOfflineBundles().then(onRefreshOfflineTrips)
                          );
                        }}
                        aria-label="Delete offline copy"
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-[#DFD5C0] bg-white text-rose-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* FINAL GET STARTED CONVERSION BAND */}
        <section className="rounded-3xl border border-[#DFD5C0] bg-[#17253B] text-white p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-bold">
              Ready to map your next family drive?
            </h2>
            <p className="text-sm text-slate-300 max-w-xl">
              Set your start and destination stops in under a minute, pick your car
              icon, and invite the backseat crew with a simple Trip Code.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto shrink-0">
            <button
              type="button"
              onClick={onStartCreateTrip}
              className="min-h-[48px] px-5 rounded-xl bg-[#C2592B] hover:opacity-95 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Create My First Trip</span>
            </button>
            {!account.isSignedIn ? (
              <GoogleSignInButton
                onClick={() => void account.signIn()}
                disabled={account.signingIn || !isOnline}
                label="Sign in with Google"
                className="min-h-[48px] justify-center"
              />
            ) : (
              <button
                type="button"
                onClick={onOpenAppHub}
                className="min-h-[48px] px-5 rounded-xl bg-white text-[#17253B] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span>Open My Trips</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#DFD5C0] bg-[#FFFDF8] px-4 sm:px-6 py-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#526075]">
          <div className="flex items-center gap-2 font-semibold text-[#17253B]">
            <img
              src="/pwa-192x192.png"
              alt="RoadQuest"
              className="w-5 h-5 object-contain shrink-0"
            />
            <span>RoadQuest · Family Road Trip Companion</span>
          </div>
          <div className="flex items-center gap-4">
            <a href="#get-started" className="hover:text-[#17253B]">
              Get Started
            </a>
            <a href="#sample-trip" className="hover:text-[#17253B]">
              Sample Trip
            </a>
            <a href="#themes" className="hover:text-[#17253B]">
              Themes
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
