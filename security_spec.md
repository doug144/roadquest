# RoadQuest Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Capability-Keyed Trip Isolation**: Every trip in `/trips/{tripId}` is keyed by a 64-character lowercase SHA-256 hex capability hash derived from `roomCode + ":" + kidAccessPin`. Unauthenticated kid tablets cannot enumerate or list `/trips` (`allow list` strictly requires `isVerifiedUser() && request.auth.uid in resource.data.ownerUids`).
2. **PII Isolation**: User email addresses and display names live exclusively in `/userProfiles/{userId}`, readable and writable only by the matching verified user (`request.auth.uid == userId`). `/trips/{tripId}` stores only opaque Firebase UIDs in `ownerUids` (bounded `<= 10`).
3. **Immutable Trip Identity**: Once created, `tripId`, `roomCode`, `kidAccessPin`, `createdByUid`, and `createdAt` can never be modified.
4. **Tiered Update Boundaries**:
   - **Claim Action (Verified Parent)**: A signed-in, email-verified user with the trip capability ID can add ONLY their own `request.auth.uid` to `ownerUids` (preserving existing owners) and update `updatedAt`.
   - **Owner Edit Action (Verified Owner)**: A user already in `existing().ownerUids` can update route/trip configuration fields, `parentPinHash`, or remove ONLY themselves from `ownerUids`.
   - **Guest / Kid Tablet Action (Capability-Scoped)**: Unauthenticated kid tablets possessing the 64-char capability `tripId` can update only kid-interactive state (`bingo`, `snacks`, `milestones`, `theme`, `currentPosition`, `routeSummary`, `stops`, `dj`, `previewPlaying`, `previewSpeedMultiplier`, `trackingMode`, `title`, `departureTime`, `family`, `updatedAt`)—or if unclaimed, owner-less trips created as guest can be claimed. Unauthenticated callers can NEVER modify `ownerUids`, `parentPinHash`, `roomCode`, `kidAccessPin`, `createdByUid`, or `createdAt`, and can NEVER delete a trip.
5. **Strict Schema & Size Guards**: Every string has a bounded `.size()`, every list is bounded (`ownerUids <= 10`, `stops <= 30`, `family <= 16`, `milestones <= 30`, `snacks <= 30`, `bingo.items <= 36`, `routeSummary.path <= 600`), and every `createdAt` / `updatedAt` enforces `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Blanket List Scrape**: Unauthenticated or non-owner queries `/trips` without `where('ownerUids', 'array-contains', uid)` -> `PERMISSION_DENIED`.
2. **Guest Enumeration**: Guessing a short doc ID like `/trips/DINO42` instead of the 64-char hex capability hash -> `PERMISSION_DENIED`.
3. **Shadow Ghost Field Injection**: Creating/updating a trip with an extra field `isAdmin: true` -> rejected by `hasOnly(...)` / `affectedKeys().hasOnly(...)` -> `PERMISSION_DENIED`.
4. **Owner Spoofing on Create**: Signed-in user A creates a trip with `createdByUid: "otherUser"` or `ownerUids: ["otherUser"]` -> `PERMISSION_DENIED`.
5. **Owner Hijack via Claim**: User B tries to wipe User A from `ownerUids` while claiming (`ownerUids: [userB]`) instead of keeping existing owners -> rejected because `incoming().ownerUids.hasAll(existing().ownerUids)` -> `PERMISSION_DENIED`.
6. **Privilege Escalation on Kid Update**: Unauthenticated tablet attempts to modify `parentPinHash` or `ownerUids` -> rejected by kid `affectedKeys().hasOnly(...)` -> `PERMISSION_DENIED`.
7. **Email Spoofing**: Signed-in user with `email_verified: false` attempts to read `/userProfiles/{uid}` or list `/trips` -> `PERMISSION_DENIED`.
8. **Cross-User PII Read**: Signed-in User A tries to `get` `/userProfiles/{userB}` -> `PERMISSION_DENIED`.
9. **Resource Poisoning (1MB ID / Unbounded List)**: Creating a trip with 500 stops (`stops.size() > 30`) or a 5,000-char `title` -> `PERMISSION_DENIED`.
10. **Immortal Field Tampering**: Updating `createdAt`, `roomCode`, `kidAccessPin`, or `createdByUid` -> `PERMISSION_DENIED`.
11. **Temporal Spoofing**: Sending a backdated client timestamp for `createdAt` or `updatedAt` instead of `request.time` -> `PERMISSION_DENIED`.
12. **Unauthorized Delete**: Unauthenticated client or non-owner attempts to delete `/trips/{tripId}` -> `PERMISSION_DENIED`.
