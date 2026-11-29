# VyaparSathi

VyaparSathi gives a kirana owner a stock ledger, a shared customer storefront, test QR checkout, sales reports, and a spoken market briefing. The first owner visit opens a skippable walkthrough in English, Hindi or Marathi. Returning visitors open the dashboard directly and can select **Replay walkthrough**. Customer links open the storefront directly. A private browser cookie keeps that shop available on the same browser and origin. The storefront link works for customers without an owner cookie. Clearing the cookie or switching browser profiles creates a different shop.

## Run

Use Node 24. Run npm ci and npm start, then open http://localhost:3000. Local startup uses SQLite when MONGODB_URI is blank. Docker Compose starts a local MongoDB replica set and persists its data in a named volume. A hosted deployment can use Atlas with MONGODB_URI and REQUIRE_MONGODB=1. Run npm test for the automated suite.

## Try an order

1. The counter starts with editable seed stock. Set the shop name and optional UPI ID under **Shop settings**. Use **Open customer storefront** to view the shop.
2. Pick products from available stock, paste a shopping list, or import a QR image, text file, or clear English list photo. QR and photo processing run in the browser. Photo OCR requires network access to load its recognition assets.
3. Choose **Get test QR**, then **Confirm test payment**. The QR contains a test reference and amount. The UPI ID stays private. No payment-provider connection, live transfer, settlement or bank verification occurs.
4. Download the receipt. The backend checks availability again, then records the test sale and deducts stock in one transaction. A repeated confirmation returns the existing receipt.
5. Open **Sales analysis** for date-range totals, demand by product, daily sales and current reorder alerts. The report can be spoken aloud. Reports label the sales as simulated.

## Market audio

**Market audio** reads recent India-focused headlines about staples, FMCG, retail, trade and inflation. Headlines come from multiple publishers discovered through topical news feeds and retain publisher attribution. The browser voices play English by default. To enable Hindi and Marathi headline translation, configure AZURE_TRANSLATOR_KEY and, for a regional resource, AZURE_TRANSLATOR_REGION. Availability of voices depends on the device. The briefing summarizes the available headlines and does not issue trading or stocking instructions.

## Deployment

Use HTTPS for a public storefront. A copied localhost link works on the development machine. Customers on other devices need the HTTPS deployment address. Choose a durable database and backup policy before onboarding shops. The older purchasing workflow's data schema and API integration tests are retained for backwards compatibility. The current storefront does not use its sign-in screen.

