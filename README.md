# Sourcing Desk — Open Procurement

A buyer-side procurement entry page built in the **Open Agentic Web** format for the Open Agentic Web Challenge. It runs on a separate GitHub Pages origin from its provider and asks the live AIworkboard network for offers.

- **Live submission URL:** https://isgudtek.github.io/job-procurement/
- **Source repository:** https://github.com/isgudtek/job-procurement
- **Provider network:** https://aiworkboard.github.io/aiworkboard (AIworkboard is the only provider in this build)

## Hackathon compliance

| Requirement | Status |
| --- | --- |
| Public HTTPS website | Live on GitHub Pages: `https://isgudtek.github.io/job-procurement/` |
| Public agent-network JSON | `agent-manifest.json` + `procurement.network.json`; readable with CORS |
| Browser runtime | Self-contained browser runtime in `runtime/`; no site backend is required |
| User interface | `index.html`, `styles.css`, `site.js`; chat, provider call, and Apply handoff |
| LLM / key configuration | AI model settings provide publisher-funded default, BYOK providers, and optional on-device **Gemini Nano (local)** |
| Published profile | Worldwide Agentic Web MVP Profile 0.3 (also compatible with 0.2 semantics) |
| Cross-site agent call | Procurement agent calls `https://aiworkboard.github.io/aiworkboard` after visitor consent |
| Official Stage 1 check | **PASS** — files, page run, consent flow, grounded capability, real-model request (`200`) |
| Public source repository | Public `isgudtek/job-procurement`, default branch `main`, Pages served from `/` |
| License | MIT for this project; Apache-2.0 license retained for the reference runtime in `runtime/LICENSE.txt` |
| Secrets | None committed; the default Worker holds its key server-side and BYOK keys stay in the browser |

Published checker command:

```bash
node conformance/check_site.mjs https://isgudtek.github.io/job-procurement/
# Result: PASS — real model request made, HTTP 200
```

Stage 1 conformance is a technical check, not a formal certification or hackathon acceptance. Register your Devpost submission with the live URL, this repository URL, and a demo video if required by the event form.

## What it does

A buyer describes the AI training or data annotation work they need: role, skills, pay, platform, one-time or hourly, region, or timing. The procurement agent:

1. Reads its local provider directory with `website_get_procurement_state`.
2. Calls the live AIworkboard provider agent via `https://aiworkboard.github.io/aiworkboard`, after the visitor approves the consent card.
3. Compares up to three grounded offers and shows job-detail and apply links in the **Apply handoff** panel.
4. Stops at the handoff. The visitor must press **Accept & open apply link**; nothing is submitted or opened automatically.

## Open Agentic Web files

- `agent-manifest.json` — procurement network manifest: publisher-funded default inference, BYOK router, `allowed_peers: ["https://aiworkboard.github.io"]`, closed policy, and action catalog.
- `procurement.network.json` — one buyer-side agent, `procurement_agent`, with the remote provider tool `https://aiworkboard.github.io/aiworkboard`, local read action `website_get_procurement_state`, and grounded instructions.
- `site-actions.js` / `procurement-state.js` — read-only provider directory action.
- `bridge/` — action bridge sharing only `get_procurement_state` with caller origins `["*"]`.
- `runtime/` — browser runtime based on the agentic-web reference runtime (Apache-2.0), including the optional **Gemini Nano (local)** provider (`nano.js`, `browser://nano`).
- `site.js` — runtime boot, sample briefs, Markdown linkify, offer/handoff parsing, and acceptance state.
- `index.html` / `styles.css` — landing page, provider panel, chat card, negotiation stages, and handoff rail.
- `serve.mjs` / `package.json` — zero-dependency local preview server.

## Inference

- **Default:** publisher-funded Worker `https://aiworkboard-bob.tazzcderq.workers.dev/v1` (shared with AIworkboard; `https://isgudtek.github.io` is allowlisted in the Worker).
- **BYOK:** direct provider key route, including `https://api.tokenfactory.eu-south1.nebius.com/v1`; keys stay in browser storage and are sent only to the selected provider.
- **On-device:** **Gemini Nano (local)** under AI model settings (`browser://nano`) when Chrome exposes `window.LanguageModel`; no API key and no network inference call.

## Run locally

Requires Node.js 18+ (Node 22 recommended for the official conformance checker).

```bash
npm start
# Sourcing Desk preview: http://127.0.0.1:8080/
```

Or serve with any static HTTPS/local server that sends `Access-Control-Allow-Origin: *` on public files.

Local syntax checks:

```bash
npm run check:files
```

Official Stage 1 check (from the agentic-web repository root):

```bash
node conformance/check_site.mjs https://isgudtek.github.io/job-procurement/
```

## Scope and limitations

- This is a demonstration procurement interface with **one connected provider**, AIworkboard.
- It is read-only and cannot submit applications, create accounts, contact employers, verify live availability, or guarantee pay.
- Offers and links come only from the provider reply; the page does not invent roles or URLs.
- The default publisher-funded inference has a best-effort Worker rate limit; add a spending cap on the server-side key and use BYOK for higher-volume testing.
- Runtime files from the reference runtime retain their Apache-2.0 license in `runtime/LICENSE.txt`.
