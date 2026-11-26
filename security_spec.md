# Firestore Security Specification (Phase 0 — Payload-First Security TDD)

## 1. Data Invariants
1. **Default Deny**: All paths outside explicitly defined collections (`studentProfiles`, `counsellorRequests`, `pathAudits`, `admins`, `peerStudyRooms`) are unconditionally denied.
2. **Verified Identity Ownership & Numeric Type Safety**:
   - A `studentProfiles/{userId}` document may only be created, read, updated, or deleted by the verified user whose `request.auth.uid == userId` (or read by a verified admin). `incoming().uid` must equal `userId` and `request.auth.uid`, and is immutable on update.
   - Numeric validation uses `isNum(val)` (`val is int || val is float`) instead of invalid `is number` syntax.
   - No PII fields (`email`, `phone`, `address`) are stored inside `studentProfiles`; even so, blanket reads are strictly prohibited (`get` requires `isOwner(userId) || isAdmin()`, `list` requires `isBootstrappedAdmin()`).
3. **Peer Study Rooms PII Isolation (Split Collection)**:
   - `/peerStudyRooms/{userId}` stores ONLY opt-in public fields (`uid`, `displayName`, `goalSlug`, `goalTitle`, `streakDays`, `microGoalsCompleted`, `statusNote`, `isPublic`, `lastActiveDate`, `createdAt`, `updatedAt`)—strictly zero emails, exam scores, or private chat data.
   - Only the verified owner can `create`, `update`, or `delete` their own presence doc. Verified peers can only `list` docs where `resource.data.isPublic == true` and `resource.data.goalSlug` is non-empty.
4. **Counsellor Request Integrity & Terminal Locking**:
   - Students can only create `counsellorRequests/{requestId}` with `uid == request.auth.uid`, `status == 'open'`, `reply == ''`, and `createdAt == request.time && updatedAt == request.time`.
   - Students can never set `status: 'replied'` or write `reply`.
   - Once `existing().status == 'replied'`, student updates are permanently locked; only verified admins can modify or override.
   - `list` queries strictly enforce `resource.data.uid == request.auth.uid || isBootstrappedAdmin()`.
5. **Path Audit Integrity**:
   - Students create `pathAudits/{auditId}` only for their own `uid` with `status == 'pending'`, `counsellorNote == ''`, and bounded `paths.size() <= 12`.
   - Only verified admins can update `status` to `'reviewed'` and write `counsellorNote`.
6. **Privilege Escalation Prevention**:
   - `/admins/{adminId}` forbids all client writes (`create`, `update`, `delete: if false`).
   - Bootstrapped admin email check strictly requires `request.auth.token.email == 'sarkarmadhu1206@gmail.com' && request.auth.token.email_verified == true`.
7. **Temporal & Volumetric Integrity**:
   - Every string checks `.size()` matching `firebase-blueprint.json`.
   - Every array checks `.size() <= MAX`.
   - Every document ID path variable on single-doc operations checks `isValidId(...)` (`^[a-zA-Z0-9_\-]+$`, `<= 128`).
   - `createdAt == request.time` on create and `createdAt == existing().createdAt && updatedAt == request.time` on update.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Shadow Field Injection on Profile or Peer Room Create**: Payload containing an extra ghost field `{ "isAdmin": true }` or `{ "email": "leak@example.com" }`.
2. **Cross-User Profile or Peer Room Spoof**: Authenticated user A creating/updating `studentProfiles/{userB}` or `peerStudyRooms/{userB}`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting to create `studentProfiles/{uid}` or `peerStudyRooms/{uid}`.
4. **Oversized Document ID Poisoning**: Creating `counsellorRequests/{200-char-invalid-id!@#}` failing `isValidId()`.
5. **Client-Forged Timestamp**: Creating `counsellorRequests/{id}` or `peerStudyRooms/{uid}` with a client timestamp `createdAt` not equal to `request.time`.
6. **Immutable `createdAt` Tampering**: Updating `studentProfiles/{uid}` or `peerStudyRooms/{uid}` with a modified `createdAt` value.
7. **Student Self-Reply Privilege Escalation**: Student creating or updating `counsellorRequests/{id}` with `status: "replied"` or modifying `reply`.
8. **Terminal State Violation**: Student attempting to edit `message` on a `counsellorRequests/{id}` whose `existing().status == 'replied'`.
9. **Blanket List Scraping**: Non-admin user listing all `counsellorRequests` without `where('uid', '==', auth.uid)` or listing non-public `peerStudyRooms`.
10. **Array Exhaustion Attack**: Writing `compared_path_ids` with 50 items (exceeds `<= 4`) or `paths` on `pathAudits` with 25 items (exceeds `<= 12`).
11. **Value Poisoning on Whitelisted Key**: Updating `displayName` to a 500-character string or `streakDays` to `99999` or a float.
12. **Self-Assigned Admin Escalation**: Regular user attempting to create `/admins/{myUid}` with `{ "role": "admin" }`.
