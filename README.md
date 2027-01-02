# HausMate

**English** · [Português](docs/README.pt.md) · [Deutsch](docs/README.de.md) · [Español](docs/README.es.md)

A light web app for people who share a home: who cleans what, who takes out the trash, who paid for the toilet paper, and whether Saturday's party is fine with everyone.

Open it in a browser or put it on your home screen. Roommates join through a link and only type their name. There are no passwords, no email addresses and no app store.

![Home, trash, shopping and parties on a phone](docs/screens.png)

## What it does

- **What to do, first.** The app opens with your own list: what to clean and by when, which party needs your answer, which bins are yours and whom to pay. Most of it is done with one tap right there. What waits for the others comes below.
- **Cleaning plan.** Pick the places, how often, and who takes turns. When someone is done, the turn moves on. They can add a photo, and roommates can confirm the work or reopen it.
- **Trash.** One tap for "I took it out". Every bin shows who is next and who did it last.
- **Shared products and costs.** Mark what is running out. Whoever buys it types the price, and it is split between the people you choose. The app suggests who should pay whom to settle up.
- **Parties.** Announce a party with date, time and number of guests. Roommates say yes or no and can add a comment.
- **Light and dark.** The app follows the device, or everyone picks what they like.
- **Six languages.** English, Portuguese, German, Spanish, Kannada and Bengali, side by side in one house. If Ana adds "Papel higiênico" from the list, Ben sees "Klopapier".

### House rules worth knowing

- **Covering does not cost you.** If you take out the trash for Ben, it stays Ben's turn.
- **New roommates join the rotation by themselves**, unless a task is limited to some people.
- **Photos** can be off, optional (the default) or required for each house. They are deleted after 30 days.
- **Parties** need a yes from everyone (the default) or from more than half. Changing the plan asks everyone again.
- **Moving out** hands your turns to the next person. Open debts stay visible until they are settled.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.19 or newer.

```sh
npm install
npm run dev
```

Open the address that Vite prints. The database is a local file, so you can try anything. To start over, delete the `.wrangler` folder.

| Command | What it does |
| --- | --- |
| `npm test` | Tests the house rules, the API and the translations |
| `npm run check` | Type check. It also fails if a translation is missing |
| `npm run build` | Builds the app into `dist/` |
| `npm run build:demo` | Builds a demo with four sample roommates into one HTML file, `dist-demo/index.html` |

## Put it online

HausMate runs on [Cloudflare Workers](https://developers.cloudflare.com/workers/) with a [D1](https://developers.cloudflare.com/d1/) database. The free plan should be enough for a few dozen houses.

1. Sign in with `npx wrangler login`.
2. Create the database with `npx wrangler d1 create hausmate`, and copy the id it prints into `database_id` in `wrangler.jsonc`.
3. Run `npm run deploy`. It builds the app, sets up the database and prints the address.

Later updates only need step 3.

## How it is built

| Folder | Contents |
| --- | --- |
| `shared/` | The rules (turns, dates, splitting, votes) and the types both sides use |
| `worker/` | The API, built with [Hono](https://hono.dev) |
| `src/` | The app, built with [Preact](https://preactjs.com). About 26 KB of JavaScript, compressed |
| `src/i18n/` | One file per language |
| `migrations/` | The database schema |
| `demo/` | The same app and API in one page, with an in-memory database |

After every change the API answers with the whole state of the house, and the app shows exactly that. Other phones pick up changes when they are opened, and every 45 seconds while in use.

**To add a language**, copy `src/i18n/en.ts`, translate it, and add it to `LANGS` in `shared/types.ts`. The type check then points to the three spots in `src/i18n/index.ts` that need it.

## Privacy and access

- The only personal data is a first name, and whatever people write or photograph.
- Shrinking a photo before the upload also removes its hidden data, such as the location.
- A sign-in lives in a cookie that scripts cannot read. The database stores only its hash.
- A second device signs in with a code that works once and expires after 15 minutes. Anyone who loses their phone can get such a code from an admin of the house.
- An admin can replace the invite link, and can delete the house with everything in it.

## Not there yet

- Push notifications. For now, a red dot shows that a party is waiting for your answer.
- Unequal splits and repeating costs such as rent.
- One person in several houses on the same device.
