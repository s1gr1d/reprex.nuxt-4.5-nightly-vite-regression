# Reproduction: Nuxt 4 Nightly + Vite 8 Duplicate WebSocket Upgrade Listeners

Minimal reproduction proving that the `server.handleUpgrade() was called more than once with the same socket` error in Nuxt 4 canary (Vite 8) is an upstream Nuxt/Vite issue, not a Sentry bug.

## Problem

After the [Nuxt Vite 8 migration](https://github.com/nuxt/nuxt/pull/35439), the Nuxt dev server crashes with:

```
ERROR [uncaughtException] server.handleUpgrade() was called more than once with the same socket, possibly due to a misconfiguration
```

## Possible Root Cause

Nuxt creates **two** Vite dev servers (client + SSR) sharing **one** HTTP server.
In Vite 8, each `createWebSocketServer` call registers its own `hmrServerWsListener` on the shared server.
When a single `vite-hmr` upgrade arrives, **both** listeners match and both call `wss.handleUpgrade()` on the same socket — the second throws.

Related upstream issues: [vitejs/vite#20504](https://github.com/vitejs/vite/issues/20504), [vitejs/vite#21319](https://github.com/vitejs/vite/issues/21319)

## Reproducing

1. Start the application
    ```bash
    pnpm install
    pnpm repro
    ```

2. Open the browser at http://localhost:3099

---

`pnpm repro` runs:

```bash
NODE_OPTIONS='--import ./_preload.mjs' nuxt dev -p 3099
```

Expected output:

```
[REPRO] addListener("upgrade", (anonymous)) on Server — existing: 0
[REPRO] addListener("upgrade", hmrServerWsListener) on Server — existing: 1
[REPRO] DUPLICATE upgrade listener — total will be 2
...
 ERROR  [uncaughtException] server.handleUpgrade() was called more than once with the same socket, possibly due to a misconfiguration 
```

3 upgrade listeners: 1 Nuxt/Nitro forwarder + **2 identical `hmrServerWsListener`** (one from `buildClient`, one from `buildServer`).

## Fix

Enable the Vite Environment API so Nuxt uses a single Vite server instead of two:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  experimental: {
    viteEnvironmentApi: true,
  },
})
```

This reduces the upgrade listeners to 2 (forwarder + one `hmrServerWsListener`) — no more duplicate `handleUpgrade` calls.

## Bisection

| Nuxt Nightly Version      | Works? |
|---------------------------|--------|
| `4.5.0-29706560.03b3a973` | Yes    |
| `4.5.0-29706616.8737f9a1` | Yes    |
| `4.5.0-29706669.2c25c357` | **No** |
| `4.5.0-29706750.76700a01` | No     |
| `4.5.0-29707008.eb46ca9f` | No     |
| `4.5.0-29707078.1126c76c` | No     |
| `4.5.0-29707094.58bd0c1d` | No     |

The regression starts at commit `10a1d3923` — `feat(vite): migrate to Vite 8 (#34256)`.
