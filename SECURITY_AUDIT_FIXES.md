# Security Audit & Bug Fixes

Summary of security hardening and reliability fixes across **Pocket Frame** (PocketBase hooks, migrations, frontend, and service worker).

---

## Security Fixes

1. **SSRF & Metadata Host Blocking (`High`)**
   - `pb_hooks/lib/validation.js` (`isBlockedMetadataHost`): Blocks `localhost`, `*.localhost`, `metadata`, `metadata.google.internal`, `127.0.0.0/8`, `0.0.0.0/8`, `169.254.0.0/16`, `100.100.100.200`, `168.63.129.16` (including 2/3/4-part shorthand, decimal, hex, and octal IPv4), IPv6 `::`, `::1`, `fe80::/10`, `fd00:ec2::254` (AWS IPv6 IMDS), and IPv4-mapped/compatible IPv6 addresses checked via `isBlockedIpv4Tuple` — while still allowing LAN Immich servers.
   - `pb_hooks/lib/http.js` (`fetchJson`): Validates URLs via `validation.normalizeHttpUrl` before calling `$http.send`.
   - `pb_hooks/lib/immich.js` (`fetchOgImageFallback`) & `pb_hooks/lib/slides.js` (`formatSlideAssets`): Validates `og:image` URLs via `normalizeHttpUrl` and URL-encodes Immich asset IDs (`encodeURIComponent(img.id)`).

2. **Strict Amazon Photos Domain Matching (`Medium`)**
   - `pb_hooks/lib/validation.js` (`isAmazonHost`), `pb_hooks/lib/fallback_providers.js`, & `src/components/AlbumManager.vue`: Restricted Amazon fallback detection from `amazon\.[a-z.]+` to known Amazon TLDs + `/photos/share/`, preventing cookie/request leakage to arbitrary `amazon.<attacker>` domains, and validated `tempLink` presigned URLs via `normalizeHttpUrl`.

3. **Cross-User Cache Isolation & Bounded `$app.store()` (`Medium`)**
   - `pb_hooks/lib/immich.js` & `pb_hooks/lib/fallback_providers.js`: Scoped cache keys by `settings.user` and `cacheTtlMs`.
   - `pb_hooks/lib/cache.js`: Added `MAX_CACHE_ENTRIES = 200` eviction to prevent unbounded `$app.store()` growth.

4. **Auth & CSRF Hardening (`Medium` / `Low`)**
   - `src/lib/pocketbase.js` & `pb_hooks/lib/settings_repo.js` (`getAuthUser`): Removed unused `pb_auth` `document.cookie` sync and cookie auth fallback; custom endpoints require `e.auth` or `Authorization: Bearer <token>`.

5. **Schema Limits, File Upload Restrictions & Ownership Rules (`Medium` / `Low`)**
   - `pb_migrations/1795100000_harden_flame_rules_and_indexes.js`: Added `idx_flame_settings_user` unique index and prevented `user` reassignment on update.
   - `pb_migrations/1795200000_harden_rules_avatar_and_limits.js` & `src/views/ProfileEditView.vue`: Removed `image/svg+xml` from `users.avatar`, enforced `shortHand` (`max: 64`) and `bio` (`max: 1000`), and verified `active_album.user = @request.auth.id` in `flame_settings` rules.
   - `pb_migrations/1795300000_harden_flame_albums_limits.js`: Set `max` on `flame_albums` (`name: 120`, `immich_url: 2048`, `amazon_url: 2048`, `fallback_urls.maxSize: 65536`).
   - `pb_migrations/1795400000_harden_flame_settings_limits.js` & `pb_hooks/lib/settings_repo.js`: Set `max` limits on `flame_settings` text/number fields and clamped `getOrCreateUserSettings` integers to match `POST /api/custom/settings`.

---

## Bug & Reliability Fixes

1. **Service Worker Cache Isolation, Quota & TTL (`High` / `Low`)**
   - `public/sw.js` & `src/stores/auth.js`: Wrapped `storeWithTimestamp` in `try/catch` for `QuotaExceededError`, added `CLEAR_USER_CACHES` on `logout()`, and ignored non-positive `cache_ttl` values so cache expiration cannot be disabled.

2. **Video Playback, Stall Watchdog & `userInteracted` Guard (`Medium`)**
   - `src/composables/useSlideshowVideo.js`: Unmutes only after `userInteracted` and advances automatically on consecutive stalled `currentTime` ticks.
   - `src/composables/useAutoHideControls.js` & `src/views/SlideshowView.vue`: Added `fromUser` parameter to `keepControlsAlive` and passed `false` on `onMounted` so initial control display does not prematurely set `userInteracted = true`.

3. **Slideshow Error Backoff & Recovery (`Medium`)**
   - `src/views/SlideshowView.vue`: Unified image/video error backoff (`onMediaError`) and scheduled a 30s `scheduleErrorRetry()` timer for media failures and non-401 load errors.

4. **Immich/Amazon Parsing & Asset Bounds (`Medium` / `Low`)**
   - `pb_hooks/lib/immich.js` & `pb_hooks/lib/fallback_providers.js`: Added depth (`> 20`) and `MAX_TIMELINE_ASSETS` (`5000`) caps in `collectAssetIds` and `fetchTimelineAssets`, and excluded `#fragment` from `shareKey`/`shareId` capture groups.

5. **Transactional Album Mutations (`Low`)**
   - `pb_hooks/slideshow_api.pb.js`: Queried `flame_settings` inside `$app.runInTransaction` for `create_album`/`delete_album` and deduplicated `ordered_ids` in `swap_albums`.

---

## Remaining Operational Hardening

- **Outbound Redirects & DNS Rebinding:** `$http.send` follows `3xx` redirects and resolves DNS in Go without a per-hop IP check. Enforce egress firewalling (block `169.254.0.0/16`, `127.0.0.0/8`, `fd00:ec2::254`, and metadata IPs) at the host/container/VPC level if untrusted users can register.
- **Open Registration (`users.createRule: ""`):** Self-registration is enabled for `/register`; restrict `users.createRule` in PocketBase if the instance is private.
- **Deploy Migrations & Assets:** Run `pocketbase migrate up` (or restart PocketBase) against `pb_data` and deploy updated `pb_public/` assets.

---

## Verification

- `npm audit --omit=dev`: 0 vulnerabilities.
- `npm run build`: Passed (rebuilt `pb_public/` assets).
- `node --check`: Passed for `pb_hooks/*.pb.js`, `pb_hooks/lib/*.js`, `pb_migrations/1795*.js`, and `public/sw.js`.
