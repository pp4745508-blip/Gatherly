# Gatherly

Gatherly is a Vite frontend backed by Firebase Authentication and Cloud Firestore.

## Run locally

1. Install Node.js LTS (npm is included).
2. In a terminal at this folder, run `npm install`.
3. `.env.local` is already configured for the existing Gatherly Firebase project. If it is missing, copy `.env.example` to `.env.local` and fill in the Firebase Web App values from Firebase Console → Project settings → Your apps.
4. In Firebase Console, enable **Authentication → Email/Password**, create a **Firestore Database**, enable **Cloud Storage** for profile photos, and add `localhost`, `127.0.0.1`, and your deployed domain to Authentication → Settings → Authorized domains.
5. In Cloudinary, create an unsigned image upload preset and set `VITE_CLOUDINARY_CLOUD_NAME` and `VITE_CLOUDINARY_UPLOAD_PRESET` in `.env.local`. These client-side values are public configuration; never put a Cloudinary API secret in Vite environment variables.
6. Apply `firestore.rules` and `storage.rules` in Firebase Console, or install Firebase CLI and run `firebase deploy --only firestore:rules,storage --project gatherly-d07bd`.
7. Press **F5** in VS Code to start Vite and open the login page, or run `npm run dev` and use the local URL it prints.
8. For hosting, run `npm run build` and `firebase deploy --only hosting,firestore:rules,storage --project gatherly-d07bd`. Add your Firebase Hosting domain under Authentication → Settings → Authorized domains.

## Razorpay test checkout

Paid event registrations use Razorpay Checkout in test mode. Firebase Cloud Functions create orders using the event price stored in Firestore, verify Razorpay's payment signature on the server, and save a registration only after payment is captured. Cancellations request full refunds through Razorpay. Free events continue to register without checkout.

The Gatherly Plus subscription feature has been removed. Deploying the updated Functions does not cancel any existing Razorpay subscription contracts; review and cancel active contracts separately in the Razorpay Dashboard before deployment.

1. Enable the Blaze plan for the Firebase project (required for deployed Cloud Functions). Install the Firebase CLI with `npm install -g firebase-tools` if needed, then run `firebase login`.
2. Create or use a Razorpay account and copy its **test-mode** API Key ID and Key Secret.
3. From this folder, run `firebase functions:secrets:set RAZORPAY_KEY_ID --project gatherly-d07bd` and `firebase functions:secrets:set RAZORPAY_KEY_SECRET --project gatherly-d07bd`. Enter the test keys only when prompted; never put the secret in frontend code or `.env.local`.
4. Deploy with `firebase deploy --only functions,firestore:rules,storage --project gatherly-d07bd`.
5. Test using Razorpay's test checkout instruments. The checkout prioritizes cards and UPI; Razorpay lists Google Pay under UPI when it is available for the account and device. The server rejects live keys so this setup cannot charge real money.

Google Pay intent can require an eligible HTTPS site, Chrome on Android, and activation on the Razorpay account. `http://127.0.0.1` is for local development and may not open the Google Pay app. Live payments also require Razorpay account approval and live keys; do not enable live keys until test payments and refunds are verified.

Vite's `VITE_` variables are embedded in browser JavaScript. Firebase Web App settings, Cloudinary cloud name, and unsigned upload preset are public client configuration, not server secrets. Never put service-account keys, Cloudinary API secrets, Gemini API keys, or other private credentials in `.env.local`.

## Ask Gatherly AI (Gemini API)

The Discover page includes **Ask Gatherly AI**, a natural-language event finder backed by the `recommendEvents` Firebase Cloud Function (`functions/index.js`) using `@google/genai` (`gemini-4-hydrogen` via the Interactions API with JSON structured output).

1. Create a Gemini API key in Google AI Studio.
2. Set the server secret for Cloud Functions:
   `firebase functions:secrets:set GEMINI_API_KEY --project gatherly-d07bd`
3. Deploy Cloud Functions:
   `firebase deploy --only functions --project gatherly-d07bd`

## Event registrations and admin tools

Free-event registrations are confirmed in a Firestore transaction that saves the attendee booking and updates the event's attendee count together. Paid registrations are recorded only after the configured Razorpay checkout verifies payment. Admins and organizers must add a cover image (up to 5 MB) when creating an event; the browser uploads it to Cloudinary with the unsigned preset, then saves the returned secure URL in the Firestore event's `image` field. Event posters appear in Discover, event details, the user dashboard, and admin/organizer event lists. Firebase Storage remains in use for profile photos. The Admin portal shows all registrations live, including free bookings, and provides attendee/event search, status filters, event editing, ticket-price updates, event cancellation, per-event ticket value, and a People & access table for assigning account roles. Ticket value uses active registrations multiplied by the current ticket price; it is an estimate, not settled payment or profit.

The Admin portal can list all registrations and accounts only when the signed-in profile has `role: "admin"` and the current `firestore.rules` are deployed. Portal roles are not self-service. Bootstrap the first admin in Firebase Console as described below; after that, an admin can assign `user`, `organizer`, or `admin` access in People & access. The affected account should sign out and back in to refresh its role.

## In-app notifications

The notification bell shows an unread-count badge and recent registration activity for attendees, organizers, and admins, plus in-app reminders for attendee events starting within 24 hours. The badge refreshes as Firestore updates arrive and while the page is open. Notifications use the existing Firestore event and registration listeners; read status is saved in browser `localStorage` for each account and portal. The Settings page can turn upcoming-event reminders on or off for that account in the current browser; registration and cancellation updates remain enabled. These are in-app notifications, not operating-system push notifications.

## Account dashboard and settings

The sidebar dashboard summarizes a user's upcoming registrations, active bookings, and saved events. Saved events can be opened from their own sidebar view. Settings lets the signed-in user update their display name; the account email and portal role are shown as read-only details.

## First administrator setup

1. Use the signup form to create your account. Public signup creates an event-attendee account only.
2. In Firebase Console → Firestore Data, open `users/{your-auth-uid}` and change `role` from `user` to `admin` for the first administrator.
3. Sign out and sign back in. The administrator session adds any missing starter listings to the `events` collection and replaces only the known duplicate starter poster URLs. Other event fields and any custom poster changes are preserved.
4. Assign `organizer` or additional `admin` roles from Admin → People & access. The affected account must sign out and back in before the new portal appears.

The Admin portal manages platform-wide events, registrations, and account access. The Event organizer portal is a separate creator workspace for creating and managing owned events and tracking attendees; admins can open it as well. Starter listings stay in the Admin view rather than appearing as organizer-created events. Public signup cannot grant admin or organizer privileges. Firestore rules let admins view all registrations while attendees and organizers can access only their own relevant registrations; free booking and event attendance are committed together in a transaction.

Existing demo content in browser `localStorage` is not uploaded automatically. The new Firestore database is seeded with the starter event listings after first admin sign-in; demo registrations and saved events remain local to the old browser data.

`auth-config.js` is retained for reference but is no longer loaded by either page. The active login, signup, event, registration, and saved-event flows use Firebase.
