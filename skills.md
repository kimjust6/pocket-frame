# Pocket Frame — Project Skills & Reference

A concise operational guide to the architecture, conventions, security boundaries, and workflows in **Pocket Frame** (`pocket-frame`).

---

## 1. Stack & Key Entry Points

- **Backend**: PocketBase (Go + SQLite in `pb_data/`), extended via Goja JSVM hooks in `pb_hooks/` and schema migrations in `pb_migrations/`.
- **Frontend**: Vue 3 (`<script setup>`), Vite 6 (`vite.config.mjs` → builds into `pb_public/`), Vue Router 4 (`src/router/index.js`), Pinia 3 (`src/stores/`), Tailwind CSS 3 + DaisyUI 4 (`tailwind.config.js`).
- **Service Worker**: `public/sw.js` (copied to `pb_public/sw.js` on build) for client-side media caching with TTL and per-user cache clearing on logout.
- **Deployment**: `scripts/push.mjs` via `phio` (with `patches/phio+0.4.0.patch` applied on `postinstall`).

---

## 2. Backend Hooks (`pb_hooks/`)

### Goja JSVM Rules
- **Always load modules inside route callbacks** using `require(__hooks + '/lib/...')` rather than relying on file-scope closures across prewarmed JSVM pool invocations (`--hooksPool=2`).
- **Custom API Endpoints** (`pb_hooks/slideshow_api.pb.js`):
  - `GET /api/custom/slideshow`: Authenticates user, loads/creates `flame_settings`, resolves `active_album`, fetches Immich shared album assets (or `fallback_urls` via Amazon Photos / Google Photos), arranges/formats slides (`{ url, type, duration }`), and returns `{ settings, images, shareInfo, statusText, albumName }`.
  - `GET /api/custom/settings`: Returns user settings and ordered `flame_albums`.
  - `POST /api/custom/settings`: Executes `action` mutations: `save_settings`, `create_album`, `update_album`, `delete_album`, `swap_albums`, `set_active_album`. Uses `$app.runInTransaction` for atomic album mutations.
- **Headers & Caching** (`pb_hooks/cache_control.pb.js`):
  - Sets `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer` on responses.
  - Sets long-lived immutable `Cache-Control` for `/assets/` and 1-week caching for `/favicon.ico`.

### Modular `pb_hooks/lib/` Responsibilities
- `settings_repo.js`: `getAuthUser(e)` (requires `e.auth` or `Authorization: Bearer <token>`), `getDefaultSettings()`, `getOrCreateUserSettings(userId)`, `resolveActiveAlbum(...)`.
- `validation.js`: URL normalization (`normalizeHttpUrl`), SSRF/metadata host blocking (`isBlockedMetadataHost`, `isBlockedIpv4Tuple`), strict Amazon Photos domain matching (`isAmazonHost`), hex color and integer clamping.
- `http.js`: `fetchJson` wrapper that validates URLs through `validation.normalizeHttpUrl` before `$http.send`.
- `immich.js`: Immich share link parsing, timeline bucket fetching (capped by depth `> 20` and `MAX_TIMELINE_ASSETS = 5000`), and `og:image` fallback.
- `fallback_providers.js`: Amazon Photos and Google Photos shared album scraping/fetching with validated URLs.
- `cache.js`: `$app.store()` cache helpers with TTL expiration and `MAX_CACHE_ENTRIES = 200` eviction; cache keys are scoped by `settings.user` and `cacheTtlMs`.
- `slides.js`: `arrangeSlides` (randomization, video prioritization, latest pin count) and `formatSlideAssets` (strips payloads down to `{ url, type, duration }`).
- `common.js` & `slideshow_helpers.js`: Shared utility helpers.
- `pocketbase-types.ts`: Generated collection TypeScript types.

---

## 3. Database Schema & Migrations (`pb_migrations/`)

- **Collections**:
  - `users`: Auth collection with `avatar` (raster images only, `image/svg+xml` disallowed), `shortHand` (max 64), `bio` (max 1000).
  - `flame_settings`: User-scoped settings (`user` unique index `idx_flame_settings_user`, `active_album` ownership enforced, numeric/text field limits).
  - `flame_albums`: User-scoped album records (`name` max 120, `immich_url` max 2048, `amazon_url` max 2048, `fallback_urls` maxSize 65536).
- **Schema Workflow**:
  - `npm run push` automatically runs `pocketbase migrate collections` to snapshot schema changes into `pb_migrations/`.
  - `npm run typegen` regenerates PocketBase types via `scripts/typegen.mjs`.

---

## 4. Frontend Architecture & Conventions (`src/`)

### Routing & Auth
- `src/router/index.js`: History-mode router with `requiresAuth` (`/`, `/settings`, `/profile`, `/profile/edit`) and `guestOnly` (`/login`, `/register`) guards using `pb.authStore.isValid && !!pb.authStore.model`.
- `src/lib/pocketbase.js`: PocketBase client instance and `getFileUrl`.
- `src/stores/auth.js`: Email/password login, registration, Google OAuth2 (`/auth/oauth/redirect`), `refreshAuth()`, and `logout()` (which clears user caches in `public/sw.js` via `CLEAR_USER_CACHES`).

### Settings & Theming
- `src/stores/settings.js` & `src/utils/settings.js`:
  - Manages DaisyUI themes (`yellowdark` for dark mode, `bumblebee` for light mode).
  - Injects `--color-primary`, `--color-accent`, and `--color-background` onto `document.body.style`.
  - Syncs `cache_ttl` updates to the active service worker (`UPDATE_SETTINGS_CACHE_TTL`).

### Slideshow Memory & Playback (`SlideshowView.vue` & Composables)
- **O(1) DOM Memory**: `SlideshowView.vue` renders only the single active slide (instant cut, no sliding DOM track) while preloading the next image in memory.
- **Video Lifecycle** (`src/composables/useSlideshowVideo.js`):
  - Loops short videos based on `video_repeat_threshold` and `video_repeat_count`.
  - Releases hardware video decoder buffers on transition (`pause()`, `removeAttribute('src')`, `load()`).
  - Unmutes only after `userInteracted` is `true` and runs a stall watchdog on `currentTime` ticks.
- **Other Composables**: `useAutoHideControls.js` (3.5s inactivity auto-hide with `fromUser` flag), `useFullscreen.js`, `useSwipe.js`, `useAuthActions.js`.
- **UI Components**: `Header.vue`, `Toast.vue`, `AlbumManager.vue`, `AlbumForm.vue`, `AuthCredentialsFields.vue`, `AuthLayout.vue`, `PageBackground.vue`, `UserAvatar.vue`.

---

## 5. Development, Verification & Formatting Commands

- **Dev server** (Vite HMR on `:5173` + PocketBase on `:8090` with `--hooksPool=2`):
  ```bash
  npm run dev
  ```
- **Production build** (outputs to `pb_public/`):
  ```bash
  npm run build
  ```
- **Serve production build locally**:
  ```bash
  npm run serve
  ```
- **Format / check formatting** (Prettier: 4-space indent, single quotes, no semicolons, `es5` trailing commas):
  ```bash
  npm run format
  npm run format:check
  ```
- **Syntax-check backend hooks & service worker**:
  ```bash
  node --check pb_hooks/*.pb.js pb_hooks/lib/*.js public/sw.js
  ```
- **Deploy via Phio**:
  ```bash
  npm run push
  ```
