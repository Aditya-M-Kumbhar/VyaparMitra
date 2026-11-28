# VyaparSathi

VyaparSathi is a buying counter for kirana retailers and their suppliers. Its English, Hindi and Marathi setup asks for a role and first task, then walks the user through a practice order. The counter remembers these device preferences. The **Try the demo** button at the top right opens an isolated practice workspace. **Open my counter** enters the account flow.

## Run

Use Node 24. Run `npm start`, then visit http://localhost:3000. Run `npm test` for the backend integration tests. Alternatively, run `docker compose up --build`. Compose persists SQLite in a named volume. The checked-in environment example contains configuration names only.

## Use two real accounts

Register a retailer and a supplier in the same Pune service zone in separate browser profiles. Add a catalogue pack as the retailer, review the list and publish the request. Open the supplier account, select the request, and quote a quantity, delivered price and arrival time. Return to the retailer, refresh the offers, review the bid and accept it. Each party can open its copy of the agreed order. Real accounts have fixed roles and see actual submissions. Seeded supplier offers are available through the demo.

The product tour runs locally without changing commercial records. Each slide supports reading aloud where the browser provides a voice. The AI guide answers product questions. Signed-in users can opt into cloud dictation and edit the result before submitting. Audio is sent to Groq when the cloud microphone is used. The server forwards the recording in memory. The browser microphone option uses the browser's own speech provider.

## Optional provider configuration

Set secrets in the ignored local `.env` or the deployment's secret manager and restart the server. The Docker image and Git repository exclude local secrets.

| Variable | Use |
| --- | --- |
| GROQ_API_KEY | Powers product Q&A with openai/gpt-oss-20b and signed-in cloud dictation with whisper-large-v3-turbo. The built-in walkthrough, typed orders and browser speech work without it. |
| RESEND_API_KEY | Transactional email for verification and password recovery. |
| MAIL_FROM | Sending address on a domain verified in Resend. |
| PORT, HOST, DATA_DIR | HTTP listener and SQLite directory. |

Free accounts have provider-specific limits. Check [Groq limits](https://console.groq.com/docs/rate-limits) and [Resend pricing](https://resend.com/pricing) before a pilot.

## Deployment and verification

Serve the Node application behind HTTPS, mount a persistent directory for DATA_DIR and configure database backups. The free example in render.yaml uses ephemeral storage and is suitable for temporary previews. Registering real customers on ephemeral storage risks losing accounts and orders. The implementation assumes a single writable SQLite instance. The catalogue currently contains six packs, and supplier matching covers three Pune zones.

API tests cover separate accounts and roles, service-zone matching, private competing bids, revisions, acceptance, sandbox isolation, device pairing and persistence after restart. Browser checks exercised Marathi onboarding at 390px and 1280px, English account signup with a personalized first page, and Hindi and Marathi buying workflows. Paid or external provider calls, real microphone audio, physical-device installation and a public HTTPS deployment require separate verification.

The [original demonstration](docs/demo.webm) records an earlier version of the sandbox. The current interactive tour is available directly from the storefront.
