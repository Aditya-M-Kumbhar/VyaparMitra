# VyaparSathi

A buying counter for kirana retailers and suppliers, with an interactive setup in English, Hindi and Marathi. **Try the demo** opens a private practice workspace. **Open my counter** opens the account workflow.

## Run locally

Use Node 24. Run npm ci and npm start, then open http://localhost:3000. Direct startup uses SQLite when MONGODB_URI is blank. Docker Compose starts the app and a single-member MongoDB replica set with a named volume and no public database port.

To exercise a real transaction, register a retailer and a supplier in the same Pune service zone using separate browser profiles. Publish a retailer request, quote from the supplier account, then review and accept from the retailer account. Both parties can open the agreed order.

## Configure providers

Set credentials in the ignored local .env or the hosted service's secret settings. Restart the application after changes. Signed-in users can open **More speech and language tools** at the counter.

| Setting | Purpose |
| --- | --- |
| MONGODB_URI | MongoDB Atlas or replica-set URI, including the database name. |
| REQUIRE_MONGODB | Set to 1 to require MongoDB for hosted deployment. |
| SARVAM_API_KEY | Default hosted dictation with Saaras v3 and speech playback with Bulbul v3. |
| AZURE_SPEECH_KEY, AZURE_SPEECH_REGION | Azure dictation and playback. Select Azure directly or permit fallback from Sarvam. |
| AZURE_LANGUAGE_KEY, AZURE_LANGUAGE_ENDPOINT | On-request language detection using the HTTPS endpoint shown for the Azure AI Language resource. |
| AZURE_TRANSLATOR_KEY, AZURE_TRANSLATOR_REGION | Optional English translation for review. Region can be blank for a global Translator resource. |
| GROQ_API_KEY, GROQ_MODEL | Optional guide Q&A and Groq dictation. The default help model is openai/gpt-oss-20b. |
| RESEND_API_KEY, MAIL_FROM | Account verification and recovery. Use a sender address from a verified domain. |
| PORT, HOST, DATA_DIR | Listener settings and local SQLite data directory. |

The selected speech service receives the recording or read-aloud text after the user initiates the action. Transcripts stay editable before submission. Azure text review shows the original and any suggested translation before applying edits. The keyboard and browser microphone can work independently of cloud credentials.

## Move data from SQLite to MongoDB

Stop the old instance and back up its SQLite files. Set MONGODB_URI to an empty replica-set database and run npm run migrate:sqlite -- .data/vyapar.sqlite. The import opens the source read-only, rejects a populated destination, and uses one transaction. Use a separately tested batch migration if the source is too large for one transaction. Check accounts, shop vocabulary and orders before switching traffic.

## Deploy and verify

The Render Blueprint requires MONGODB_URI. Deploy behind HTTPS, configure MongoDB network access, and check backups before accepting customer data. Atlas Free is a development tier. See the [Atlas setup guide](https://www.mongodb.com/docs/atlas/tutorial/deploy-free-tier-cluster/).

Run npm test for the automated suite. Set MONGODB_TEST_URI to a local replica set or dedicated test cluster to repeat the API tests with temporary MongoDB databases. Provider tests use mocked responses. Live cloud speech, email and public deployment need separate verification with configured resources.

[Original sandbox demonstration](docs/demo.webm)
