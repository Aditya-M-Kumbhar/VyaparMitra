# VyaparSathi

A voice-first purchasing counter for independent kirana shops and their suppliers. The illustrated storefront opens into a private demo with a shared order book and supplier desk. All orders and sample prices belong to the demo.

## Run locally

Use Node.js 24. No API keys or package downloads are required to run the app.

```sh
npm start
```

Open http://localhost:3000. Run `npm test` for the transaction integration test. Alternatively run `docker compose up --build` and open the same address. Compose mounts a named volume for the shop database.

## Try the counter

1. Choose **Retailer**. Add Britannia Good Day, ₹10 pack, four cartons. Correct the quantity to three. Save a shop nickname under **Shop vocabulary**.
2. Review and publish the request with a 09:00 cut-off. Switch to the supplier desk and prepare a quote. Check the quantities, delivered price and arrival before publishing.
3. Return as the retailer. To explore comparison, load the labelled example offers on a fresh three-carton request. Compare on-time, late and partial coverage, then change the delivery cut-off.
4. Review the winning offer and explicitly confirm the demo order. The winning supplier can see the matching order. Pair a second browser through the retailer sharing action to reuse the shop vocabulary.

Watch the [30-second silent walkthrough](docs/demo.webm) for the complete transaction using typed input. The illustration was created for this project. The [pitch deck](docs/pitch.pdf) describes the proposed Pune pilot and its measurement plan.

## Implementation and verification

Node serves the frontend and API from one origin. The backend stores the order book, vocabulary and receipts in SQLite. Workspace credentials are random bearer tokens stored hashed on the server. Invitations expire after five minutes and can be redeemed once. A paired device has retailer access. Demo owners can switch personas.

Browser speech recognition and synthesis depend on device, browser, language and network support. The browser may send speech to its recognition provider. Typed commands and catalogue forms provide an alternative. The catalogue and command interpreter are deterministic. The welcome screen supports English, Hindi and Marathi. Some workspace controls and confirmations are in English.

The integration test covers workspace isolation, cross-device access, role restrictions, revised quotes, duplicate acceptance and persistence after restart. Desktop Edge was used at 390px and 1440px viewport widths. Physical-device installation, microphone transcription and hosted operation still need testing. The offline cache supports the welcome screen; commercial actions require a connection.

## Hosting

The runtime accepts PORT, HOST and DATA_DIR as environment variables. The Compose image binds to all interfaces and keeps SQLite under /app/data. For multi-device use, serve the application over HTTPS on one shared hostname.

The included Render Blueprint describes an ephemeral demonstration. Connect this repository to Render as a Blueprint, inspect the plan and deploy it, then open /health and repeat the first order. The free configuration uses temporary storage. For a pilot, provision a persistent volume, set DATA_DIR to its mount point and configure backups. Temporary instances can lose shops and orders on redeploy. No live supplier integrations or payment services are connected.

