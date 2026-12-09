# 4DNova 4D Notebook (`My Notes` / `心水笔记`) — Scope 1 Design Specification

- **Date**: 2026-12-10
- **Status**: Draft (Pending Builder Check & User Approval)
- **Scope**: Scope 1 — Apple-Notes-style 4D Notebook, Dual Local Persistence, Non-Intrusive One-Time Cloud Backup (Album QR Recovery Card + Optional Google Sign-In), Inline `.ics` Draw Reminder, and Neutral Live Draw Match Alerts.
- **Deferred (Scope 2)**: Upgraded Dream Dictionary & Car-Plate 42-Year Checkup Share Cards.

---

## 1. Intent & Why

In the crowded MY/SG 4D market, live result speeds are commoditized across incumbents. 4DNova's asymmetric retention wedge is **pre-draw capture + instant verification + zero-nag live matching**:
- Punters capture lucky numbers in 5 seconds (car plates, dreams, birthdays) in an **Apple-Notes-style** minimalist workspace.
- Entering a 4-digit number immediately surfaces 4DNova's illustrated Dream Dictionary (`dict-4d/{xx}.json`) and 42-year Straight/Box history (`history/s00..s63.json`).
- **Zero forced login**: Users write notes immediately with zero onboarding gate.
- **Usage-gated, one-time backup**: Only *after* the user creates `>= 1` note does a calm banner offer to protect their notes—either by saving a **one-time QR Recovery Card image** to their phone album (no WhatsApp jump, no password, no Facebook Login) or optional **Google Sign-In**. Once saved, future note edits auto-sync silently to the same encrypted cloud vault so the user **never** has to save multiple QR images or get nagged again.
- **Neutral Live Draw Matching**: When live draws match a saved note (Straight or Box), alerts use strictly neutral wording (never "Congratulations!" / "恭喜中奖").

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. Add a 6th primary navigation route **`/notes`** (`/zh-cn/notes`, labeled `Notes` / `心水笔记`) in `src/components/Navbar.tsx` and `src/App.tsx`, with a subtle gold indicator dot when an unacknowledged live draw match exists.
2. Provide an Apple-Notes-style index list and minimalist **2-field editor** (`4D Number` + `Note / Memo`) with 300ms debounced auto-save and inline Box (`包字`) matching toggle.
3. Auto-load the 4D number's illustrated Dream Dictionary (`loadDictShardFor4D` + `DreamIllustration`) and 42-year Straight/Box hit summary (`loadHistoryShardForNumber` + `loadHistoryMeta`) directly inside the note view, with a link to `/4d-history/:num4d`.
4. Provide an inline **Draw Reminder** toggle + one-tap `.ics` calendar export (Wed/Sat/Sun 18:55 MYT recurring reminder) — **never** an exit-blocking alarm modal.
5. Guarantee durability via **dual local storage** (`IndexedDB` + `localStorage` mirror + best-effort `navigator.storage.persist()`) plus **usage-gated cloud backup** (`note_vaults/{vaultId}` via QR Recovery Card or `users/{uid}` via optional Google Sign-In).
6. Match incoming live draws (`live_draws/{region}`) client-side against saved notes (Straight + Box permutations) and surface a **strictly neutral** alert banner/toast with a direct jump button to the matched note.

### Non-Goals (Scope 1)
- Upgrading Dream Dictionary or Car-Plate 42-Year Checkup Share Cards (Scope 2).
- Closed-app background Web Push / FCM server infrastructure or Telegram Bot alerts.
- Open UGC feeds, public comments, likes, or image uploads inside notes.
- Facebook Login or SMS Phone OTP.

### Anti-Goals
- **No forced sign-in** before writing or viewing notes.
- **No exit modal** prompting "Set an alarm?" when navigating away from a note.
- **No repeated QR saving**: The QR card encodes only the permanent vault key (`vaultId.vaultKey`), never the note contents; once acknowledged, the backup prompt disappears permanently and switches to a calm `☁️ Auto-synced` indicator.
- **No celebratory copy** ("Congratulations!", "You won!", "恭喜中奖", confetti) on live draw matches, because unbetted saved numbers cause regret if congratulated.
- **No WhatsApp redirect** for backup links (avoids scam paranoia among older MY/SG users).

---

## 3. Constraints

- **Design System**: Must follow `DESIGN.md` — `#F7F5F0` Warm Alabaster canvas, `#FFFFFF` `rounded-2xl border-[#E5DFD2]` cards, `#0F1218` Obsidian / `#C89B3C` Gold buttons (`h-9`/`h-10 rounded-xl`), `>= 12px` (`text-xs`+) minimum typography, `font-mono-num` tabular numerals, bilingual EN/ZH (`useLanguage()`), and zero horizontal overflow down to `335px`.
- **Firebase Spark Compatibility**:
  - Keep `live_draws/{region}` read-only (`allow write: if false`).
  - Pack each user's entire notebook into **1 single Firestore document** (`note_vaults/{vaultId}` or `users/{uid}`), plain text only (no images), capped at `<= 200` notes / `< 100 KB` payload, with debounced cloud writes (`1500ms`) and local-first reads so Firestore read/write quotas remain minimal.
  - Subscribe to `live_draws` for note matching **only when `notes.length > 0`** (users with zero notes trigger zero extra Firestore reads).

---

## 4. Architecture & Approaches Considered

### Approach Comparison for Cloud Backup (No Facebook, No WhatsApp)
1. **Offline-only `localStorage` + manual JSON export**: Rejected — iOS Safari ITP clears `localStorage`/`IndexedDB` after 7 days of non-use in regular tabs, WebViews isolate data, and manual JSON files intimidate uncles/aunties.
2. **Phone SMS OTP**: Deferred — requires Blaze pay-as-you-go billing and App Check abuse protection; right fit for Phase 2 once traffic/monetization scales.
3. **Selected Approach — Dual Local Store + Usage-Gated One-Time Cloud Vault (QR Recovery Card + Optional Google Sign-In)**:
   - Zero login wall, zero SMS cost, zero Meta App Review risk, zero WhatsApp scam suspicion.
   - QR card stores a 128-bit `vaultId` + 128-bit AES-GCM `vaultKey` (kept client-side in QR/URL `#fragment` and local device storage). Saving the card **once** to the phone photo album protects all current and future notes automatically.

---

## 5. Detailed Design

### 5.1 Data Model (`src/types/notes.ts` & `src/utils/notesStorage.ts`)

```ts
export interface NoteItem {
  id: string;           // random UUID / nanoid
  num: string;          // 0-4 digits during typing; 4-digit normalized e.g. "8842" for matching
  note: string;         // plain text memo (trimmed, max 500 chars)
  boxEnabled: boolean;  // default true: match Box/iBox permutations during live draws
  createdAt: number;    // epoch ms
  updatedAt: number;    // epoch ms
}

export interface NotebookMeta {
  backupAcked: boolean;       // true once user clicks Save QR / "I saved it" / Google Sign-In / Restores from QR
  vault?: {
    vaultId: string;          // 32-char hex (128-bit)
    vaultKeyB64: string;      // base64url 128-bit AES-GCM key (stored locally + inside QR card; never sent unencrypted to Firestore)
  };
  google?: {
    uid: string;
    email?: string;
  };
  lastSyncedAt?: number;
}
```

- **Local Dual Persistence**:
  - Primary local store: `IndexedDB` (`4dnova_notes_db`, object store `notebook`) + mirrored synchronously/immediately to `localStorage` (`4dnova_notes_v1` and `4dnova_notes_meta_v1`).
  - On startup, read both `IndexedDB` and `localStorage`; if one was cleared, recover from the other and re-mirror. Call `navigator.storage?.persist?.()` once when the first note is saved.
  - Detect common in-app WebViews (`WhatsApp`, `MicroMessenger`/`WeChat`, `FBAN`/`FBAV`, `Line`) and show a soft one-line hint when viewing notes: *"Opened inside in-app browser — save a Recovery Card or open in Safari/Chrome so notes stay safe."*

### 5.2 Usage-Gated Backup & "No Repeated Prompts" State Machine

1. **Empty Notebook (`notes.length === 0`)**:
   - Show clean empty state with `+ New Note` CTA and a small secondary link: `Have a Recovery Card? Restore Notes` (for returning users on a new phone).
   - **Zero** backup warning banners or login prompts.
2. **Active Local-Only Notebook (`notes.length >= 1 && !meta.backupAcked`)**:
   - Show one calm, non-blocking amber-ivory banner above the list:
     - EN: *"Your notes are saved on this browser only. Protect them once — future edits sync automatically."*
     - ZH: *"笔记目前仅保存在本机。备份一次即可防丢——之后新增或修改会自动同步，无需重复保存。"*
     - Actions: **`Save Recovery Card`** (primary) | **`Sign in with Google`** (secondary) | dismissible for session (`Remind later` button or stays subtle).
3. **One-Time QR Recovery Card Flow**:
   - Clicking **`Save Recovery Card`** generates `(vaultId, vaultKey)` via `crypto.getRandomValues` (if not already created), encrypts `{ notes, updatedAt }` with AES-GCM (`vaultKey`), writes to Firestore `note_vaults/{vaultId}`, and opens the **Recovery Card Modal**.
   - The modal renders a clean, branded card (`html-to-image` PNG export, ~600×820px) containing:
     - 4DNova (星耀万字) header + **"Personal 4D Notebook Recovery Card / 个人心水笔记恢复卡"**
     - Crisp QR code encoding `${origin}/notes#restore=${vaultId}.${vaultKeyB64}` (plus human-readable short code fallback `${vaultId}.${vaultKeyB64}` displayed below for manual paste if needed)
     - Clear 1-line reassurance in both EN/ZH: *"Save this image to your Photos once. All future notes auto-sync — never share with others."* / *“此卡只需存相册一次，日后新记号码自动同步 · 请勿转发他人”*
   - **Acknowledgment (`backupAcked = true`)**:
     - Clicking **`Save Image to Phone`** triggers PNG download (`navigator.share` file sheet on mobile when supported, falling back to `<a download>` + inline preview instruction on iOS if needed), immediately sets `backupAcked = true` (persisted locally **and** inside the synced vault), and switches the banner permanently to a calm `☁️ Auto-synced · One-time card saved` pill.
     - For users who take a manual screenshot instead of tapping the save button, a clear secondary link directly beneath the card reads: **`I already took a screenshot (Don't remind again)`**, which likewise sets `backupAcked = true`.
4. **Restore Flow (Album QR / URL Hash / Manual Code)**:
   - Opening `/notes#restore=<vaultId>.<vaultKeyB64>` OR tapping **`Restore Notes`** -> selecting the Recovery Card photo from the phone album (`<input type="file" accept="image/*">`, decoded offline via `jsqr` on an offscreen `<canvas>`) -> fetches `note_vaults/{vaultId}`, decrypts with `vaultKeyB64`, merges with any local notes (deduplicated by `id`, newest `updatedAt` wins), marks `backupAcked = true`, clears `#restore=` from `window.location.replaceState`, and continues auto-syncing to that vault.
5. **Optional Google Sign-In Flow & Dual-Backup Coexistence (Engineering Call)**:
   - Uses Firebase Auth `GoogleAuthProvider` (`signInWithPopup`, falling back to `signInWithRedirect` if popup blocked).
   - Stores notes in `users/{uid}` protected by `request.auth.uid == uid`. On first link, merges existing local notes with any existing cloud notes in `users/{uid}` and sets `meta.google = { uid, email }`, `backupAcked = true`.
   - **Independent Backends (No Stale QR Cards)**: `meta.vault` and `meta.google` are stored independently (not mutually exclusive). If a user has *both* an Album QR Recovery Card (`meta.vault`) and Google Sign-In (`meta.google`), edits dual-write (1500ms debounced) to both `note_vaults/{vaultId}` and `users/{uid}` so neither backup ever goes stale. Signing out of Google clears only `meta.google` while keeping local notes and any `meta.vault` active. Users can also generate a QR Recovery Card even if already signed in with Google.

### 5.3 Firestore Security Rules (`firestore.rules`)

Extend `firestore.rules` while preserving existing `live_draws/{region}` rules untouched:
- `users/{uid}`:
  - `allow get, create, update: if request.auth != null && request.auth.uid == uid && request.resource.data.keys().hasOnly(['notes', 'updatedAt', 'v']) && request.resource.data.notes is list && request.resource.data.notes.size() <= 200;`
  - `allow list, delete: if false;`
- `note_vaults/{vaultId}`:
  - `allow get: if vaultId.matches('^[a-f0-9]{32}$');`
  - `allow create, update: if vaultId.matches('^[a-f0-9]{32}$') && request.resource.data.keys().hasOnly(['ciphertext', 'iv', 'updatedAt', 'v']) && request.resource.data.ciphertext is string && request.resource.data.ciphertext.size() <= 120000 && request.resource.data.iv is string && request.resource.data.iv.size() <= 64 && request.resource.data.updatedAt is number && request.resource.data.v == 1;`
  - `allow list, delete: if false;`

### 5.4 Apple-Notes-Style UI & Live Enrichment (`/notes` — `src/pages/NotesPage.tsx`)

Follows the unified 4-slot editorial layout in `DESIGN.md`:
1. **Header Card (`bg-white rounded-2xl border border-[#E5DFD2]`)**:
   - Title: `My 4D Notes` / `心水笔记`, count badge (`X notes`), backup status pill (`☁️ Auto-synced` or `Local only` -> opens backup/restore modal on click), **`+ New Note`** Obsidian button, and **`Restore`** utility button when unbacked.
   - Inline subtle search filter (`Filter by number or memo...`) when `notes.length >= 4`.
   - Usage-gated backup banner (only visible when `notes.length >= 1 && !meta.backupAcked`).
2. **Master-Detail / Index-First Flow**:
   - **Mobile**: Index list view (`[8842]  My new car plate · Box ON · 12 hits` sorted by `updatedAt` desc) -> tapping a note or `+ New Note` opens the clean Note Detail view with `< All Notes` back link.
   - **Desktop (`lg:grid-cols-[340px_1fr]`)**: Clean Apple-Notes split view (left index list, right active editor + instant insights).
3. **2-Field Note Editor**:
   - Field 1: Large `font-mono-num` 4-digit input (`0000`–`9999`, numeric keypad `inputMode="numeric"`).
   - Field 2: Clean auto-growing memo textarea (`"e.g. Dreamt of golden snake / Car plate at junction"`).
   - Inline slim toolbar below fields (no exit popups):
     - **`Box Match (包字)`** toggle (default ON)
     - **`Draw Reminder (.ics)`** pill button (downloads/opens recurring Wed/Sat/Sun 18:55 MYT `.ics` calendar file)
     - Subtle `Saved` micro-status (`300ms` debounce) + `Delete` icon button (with inline confirm).
4. **Instant Dictionary & 42-Year History Panel (Auto-Loaded on 4 Digits)**:
   - As soon as `num` reaches 4 digits (`/^\d{4}$/`):
     - Loads `loadDictShardFor4D(num)` + `DreamIllustration` (showing matching Magnum / SportsToto / Damacai / Tua Pek Kong 3D meanings + art).
     - Loads `loadHistoryShardForNumber(num)` + `loadHistoryMeta()` showing compact **Straight Hits**, **Box/Perm Hits**, **Last Seen Date**, and a `View Full 42-Year History ↗` link to `/4d-history/${num}`.

### 5.5 Neutral Live Draw Match Alerts (`src/utils/liveNoteMatcher.ts` & `src/context/NotesContext.tsx`)

- **When matching runs**:
  - `NotesContext` holds current `notes` in memory across the app.
  - Only when `notes.length > 0`, a lightweight live draw watcher (`subscribeLiveDraw` across active regions `['west', 'east', 'sg', 'cambodia']` on `/notes` and `/`, or reusing `LiveResultsPage` feed snapshots when on Live Results) checks incoming 4D numbers (`P1, P2, P3, SP, CO` across all 11 operators).
  - For each note with valid 4 digits:
    - Exact match (`drawNum === note.num`) -> `matchType: 'straight'`
    - Else if `note.boxEnabled && canonicalKey(drawNum) === canonicalKey(note.num)` -> `matchType: 'box'`
- **Draw Eligibility Filter (Engineering Call)**:
  - Because `live_draws/{region}` retains the latest completed draw snapshot (`doc.updatedAt`, `doc.isLive`) on non-draw days, newly created notes must **not** trigger false alerts for draws that already finished beforehand.
  - A draw snapshot is eligible to alert `note` only if:
    1. `doc.isLive === true` (active draw in progress), **OR**
    2. `Date.parse(doc.updatedAt) >= note.createdAt` **and** the draw date (`DD`) is within the last 7 days (so a note saved Saturday morning still alerts when the user opens the app Monday morning after missing Sunday's draw, while a note created Monday afternoon ignores Sunday's completed snapshot).
- **Two-Layer Deduplication vs Unacknowledged State (Engineering Call)**:
  - `4dnova_note_toast_seen_v1` (deduplication set): `${drawIsoDate}:${opCode}:${tier}:${drawNum}:${note.id}` prevents repeated browser `Notification` pings during 3-second live updates.
  - `4dnova_note_unacked_v1` (persistent unacknowledged match list): Controls the **Navbar gold indicator dot** and **top neutral alert banner**. A match stays unacknowledged until the user explicitly clicks `[View Note]`, clicks `Dismiss`, or opens that matched note inside `/notes`.
- **Strictly Neutral Copy & UI**:
  - Top non-blocking banner (below Navbar or at top of Live/Notes view) + optional browser `Notification` (only if user previously granted permission via an explicit opt-in button in Notes, never auto-prompted on load):
    - EN: `Live draw match: 8842 (Box · 8428) appeared in SportsToto Special · [View Note]`
    - ZH: `开彩比对：你记的 8842（包字 · 8428）在多多开出特别奖 · [查看笔记]`
  - Clicking `[View Note]` navigates directly to `/notes?id=<noteId>` (localized via `toPath`).

---

## 6. Builder Check Focus Areas (Left Explicit for Planning)

- Exact QR generation & offline album image decoding libraries (`qrcode` + `jsqr`) vs bundle splitting (lazy-load `qrcode`, `jsqr`, `html-to-image`, and `firebase/auth` only when `/notes` or backup/restore modals open so initial `/` bundle stays fast).
- Conflict resolution when merging local + cloud notes (`union by id`, picking higher `updatedAt`, preserving local deletions via soft-tombstones `{ id, deletedAt }` or clean array merge capped at 200 items).
