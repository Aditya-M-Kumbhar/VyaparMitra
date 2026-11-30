# VyaparSathi

VyaparSathi gives a kirana owner a stock ledger, a shared customer storefront, test QR checkout, sales reports, and a spoken market briefing. The first owner visit opens a skippable walkthrough in English, Hindi or Marathi. Returning visitors open the dashboard directly and can select **Introduction** in the top bar. Customer links open the storefront directly. **How to shop** opens the customer introduction. **Your list** jumps to the basket. Owners viewing their storefront can select **Back to owner portal**. A private browser cookie keeps that shop available on the same browser and origin. The storefront link works for customers without an owner cookie. Clearing the cookie or switching browser profiles creates a different shop.

## Run

Use Node 24. Run npm ci and npm start, then open http://localhost:3000. Local startup uses SQLite when MONGODB_URI is blank. Docker Compose starts a local MongoDB replica set and persists its data in a named volume. A hosted deployment can use Atlas with MONGODB_URI and REQUIRE_MONGODB=1. Run npm test for the automated suite.

## Try an order

1. The counter starts with editable seed stock. Set the shop name and optional UPI ID under **Shop settings**. Use **Create shopping list** on the dashboard to open the list builder.
2. Use the list builder to speak, pick products, paste a shopping list, or import a QR image, text file, or clear English list photo. The draft stays in the current tab across a reload. Download it before checkout if you want to reuse it later. QR and photo processing run in the browser. Photo OCR requires network access to load its recognition assets.
3. Choose **Get test QR**, then **Confirm test payment**. The QR contains a test reference and amount. The UPI ID stays private. No payment-provider connection, live transfer, settlement or bank verification occurs.
4. Download the receipt. The backend checks availability again, then records the test sale and deducts stock in one transaction. A repeated confirmation returns the existing receipt.
5. Open **Sales analysis** for date-range totals, demand by product, daily sales and current reorder alerts. The report can be spoken aloud. Reports label the sales as simulated.

## Market audio

**Market audio** reads recent India-focused headlines about staples, FMCG, retail, trade and inflation. Headlines come from multiple publishers discovered through topical news feeds and retain publisher attribution. The browser voices play English by default. For Hindi and Marathi headline translation, the existing SARVAM_API_KEY is sufficient. Azure Translator is optional. If configured, Azure is tried first, with Sarvam as the fallback. Availability of voices depends on the device. The briefing summarizes the available headlines and does not issue trading or stocking instructions.

## Deployment

Use HTTPS for a public storefront. A copied localhost link works on the development machine. Customers on other devices need the HTTPS deployment address. Choose a durable database and backup policy before onboarding shops. The older purchasing workflow's data schema and API integration tests are retained for backwards compatibility. The current storefront does not use its sign-in screen.


## Walk through a populated shop

Choose **Explore sample shop** on the intro or open http://localhost:3000/?demo=1. A fresh sample shop starts with nine products, six sample receipts for the current month and one reorder alert. Its storefront, stock edits and additional test sales stay in that sample shop. **Return to my shop** opens the regular counter.

On the customer storefront, choose **Speak a shopping list**. Dictate or type a complete list in English, Hindi or Marathi. Browser dictation collects multiple results until you finish. With Groq enabled, the complete transcript is interpreted together. Check each line in spoken order and resolve any unclear items before adding the list. For example, the English review can suggest box when it hears kartoon, then ask how many listed packs one box contains. The user chooses the product, meaning and count before anything changes. The Remember option saves that meaning and conversion on this browser for that shop, product and language. When a product is unclear, the review asks for the product and quantity. Giving it a nickname teaches that browser to recognize the nickname on later shopping lists. Use Hear the question for a spoken clarification. When the customer chooses Sarvam, up to twelve confirmed vocabulary terms can accompany the recording as recognition hints. The app stores confirmed words locally.

## Render environment

Create the Render Blueprint from the repository. Set MONGODB_URI to the Atlas database-user connection string, including the database name, and configure Atlas network access for your Render service. The Blueprint already binds the server and requires MongoDB. Verify /health and open /?demo=1 on the deployed hostname.

| Variable | Usage in the retail flow |
| --- | --- |
| MONGODB_URI | Required by the Render Blueprint. |
| SARVAM_API_KEY | Enables the Sarvam backup microphone and Hindi and Marathi headline translation. |
| GROQ_API_KEY | Optional catalogue-aware interpretation of customer transcripts when the customer opts in. Set GROQ_MODEL only to override the built-in model. |
| AZURE_TRANSLATOR_KEY and AZURE_TRANSLATOR_REGION | Optional alternate provider for Hindi and Marathi headline translation. The region can be empty for a global Translator resource. |

English market RSS uses no key. The primary microphone uses browser speech support. With Sarvam configured, cart, sales, market and clarification read-aloud use playable audio, with a device-voice fallback. When SARVAM_API_KEY is configured, customers can choose Use Sarvam backup and explicitly send a short recording for transcription. Azure Speech, Azure AI Language and Resend belong to integrations retained from the earlier workflow. The current retail storefront can run without those credentials. Test QR requires no UPI gateway key.

## Browser regression check

Run npm run test:browser with Microsoft Edge installed, or set BROWSER_EXECUTABLE to a Chromium executable. The suite starts a separate server and database. Set TEST_LIVE_EXTERNAL=1 to exercise live OCR assets and market feeds as well. Set MONGODB_TEST_URI to a dedicated test replica set to run the browser suite with MongoDB. It uses and removes its own temporary database. Microphone events and speech playback use test doubles so the tests can run without audio devices.


## Supplier bids

Open **Supplier bids** from the owner navigation. **Try sample bids** starts a practice request and shows three labelled quotes. Compare their price, delivery time and coverage, or switch to the supplier view to enter a quote. This practice workspace uses wholesale orders and stays separate from customer test checkout and retail stock.

## Owner restocking and market tips

From Inventory, open **Restock by voice** and choose **Build stock list by voice**. Dictate several wholesale products in one take, review the proposed products and quantities, and save the draft. Confirmed product nicknames go into the wholesale workspace vocabulary and can be reused in later requests. The wholesale practice workspace is separate from retail checkout.

In **Market audio**, **Play market briefing** reads the latest available headlines. **Hear shop tips** sends fresh headlines and basic active-stock context to Groq for a short spoken explanation and practical checks before ordering. It attributes the suggestions to available publishers and withholds suggestions when fresh evidence is unavailable. The owner decides what to buy. The same GROQ_API_KEY and SARVAM_API_KEY enable these features.
