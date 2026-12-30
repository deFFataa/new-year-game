# Salubong 2027

A family game night for a host, a TV and up to 30 players. Memory Mayhem is a six-mode memory challenge. Mystery Briefcase uses an original game-show presentation with a banker, audience votes and peso prizes.

## Run the party

Use Node.js 22.12+ or 24 and npm. From the project root, run

```sh
npm ci
npm run dev
```

1. Open [the host dashboard](http://localhost:5173/). Opening the dashboard creates a room or restores the previous one. The Host menu can create another room.
2. Put the host, phones and TV on the same Wi-Fi network. Allow inbound connections to TCP port 5173 on your private network. Use the LAN address printed by the server on other devices. Guest Wi-Fi with client isolation can prevent devices from connecting.
3. Open **TV Display** on the host. Open the displayed address on the TV and enter the room code, or open the linked tab and move it to a second monitor. Press the fullscreen button on the TV. A click also enables browser audio.
4. Have players scan the QR code or visit `/?join` on the same server. Each enters the five-character code if needed, chooses an avatar and enters a unique nickname. A refresh in the same browser at the same address restores that seat. Use separate browser profiles for multiple test phones.
5. Select **Start game** to review settings and launch. The gear saves settings without launching. **Next** skips a timed phase or advances a manual leaderboard. **Back to lobby** keeps players connected for another game.

For a rehearsal, **Add demo players** adds up to four clearly labeled simulated players. They submit random answers and votes. The host handles case selections for a demo contestant. To play personally with no phones or multiplayer service, run `npm run local` and open [single-device mode](http://localhost:4173/?local). The browser runs the same game engine in memory. Reloading ends a local game.

## Game settings

- Memory Mayhem defaults to three Normal rounds with two questions, 15 seconds to study and 15 seconds to answer. Study time 0 selects the difficulty default. Selected modes cycle in selection order unless randomized. Object and missing-item questions share the study grid. Number, color and position questions each get a new pattern. Submit multiple selections explicitly. Speed adds up to 50 points before the optional final doubling. Each new memory match starts at zero.
- Family photo mode accepts up to six photos. Prepare one or more questions with four distinct choices and mark the correct choice. Photo rounds use up to the configured number of questions available on each photo. Photos rotate as photo rounds occur. The host resizes images locally before sending. Drafts only last in the current tab. Photos and questions are excluded from saved settings. Like any displayed content, they can be captured by participants.
- Mystery Briefcase defaults to 16 cases, virtual PHP prizes, a ₱2,000 per-game cap and openings of 4, 3, 3, 2, 1 and 1. Classic uses 26 cases. Changing format resets the amounts and schedule. Use distinct positive amounts within budget and at least two opening rounds totaling the case count minus two. The banker applies early, middle and late percentages to all remaining amounts including the reserved case. Manual mode waits for the host to publish an offer. Editing a live offer resets votes. Accepting requires confirmation. What-if play keeps the accepted payout.
- Cash mode records prizes for manual settlement. The app does not transfer money. Game history tracks cash totals by currency in the host browser. Virtual prizes never contribute to cash totals or memory points.
- Audio settings control room effects, room volume and per-device mute. For music, select a local audio file on the playback device. It plays on loop and stays on that device. No soundtrack download is required. Use the TV for playback and mute nearby devices to avoid echoes.

Sample configs live in [shared/contracts.ts](shared/contracts.ts) as `defaults`, `brief` and `format(true)`. [shared/engine.ts](shared/engine.ts) owns transitions and creates phase-specific public views. [server.ts](server.ts) authenticates socket sessions, validates commands and drives the clock. Client clocks only display remaining time.

## Verify

```sh
npm test
npm run build
npx playwright install chromium --only-shell
npm run browser
```

The browser check serves the production build on port 4179 and closes its server afterward. Set `TEST_URL` to a running root URL with a trailing slash to test that server instead. The check drives separate host, TV, contestant and audience sessions, a phone refresh, both games, a vote, and local play.

## Deploy

Build and serve from a single persistent Node process at the root of a site. Run the commands below with your own public origin.

```sh
npm ci
npm run build
PORT=5173 PUBLIC_URL=https://party.example.com npm start
```

See [.env.example](.env.example) for variable names. Export them in the process environment. To use a local file, copy the example to `.env` and run `node --env-file=.env --import tsx server.ts --production` after building. Omit the trailing slash from PUBLIC_URL. Set it to the correct LAN origin if automatic network selection chooses a VPN or another network adapter.

Forward HTTP requests and WebSocket upgrades, including `/socket.io/`, to the same Node service. Use HTTPS for remote play. Keep the deployment private to the family. Anyone with a room code can view the TV feed. Keep the host browser and session storage private.

Rooms, tokens and active games are in process memory. A server restart clears them, and rooms without clients expire after 12 hours of inactivity. Use one replica and avoid restarting during a party. Preferences and history are browser-local. Static hosting of `dist/` alone supports `/?local` only.

## Photo booth

Open [Photo booth](http://localhost:5173/photobooth) from the host or player header. **Back to game** returns to your room. Live camera access requires permission and HTTPS or localhost. On an HTTP LAN address, use **Choose photos** to select pictures from the device.

### Layouts and photos

The studio starts with a four-photo strip. Open **Layouts** to browse 32 designs, including strips, equal grids and collages with different photo sizes. Filter by photo count to narrow the choices. Each thumbnail shows its number of photos. Selecting a layout keeps your photos, filters and caption. Pictures outside a smaller layout stay available when you expand it again.

To make a custom layout, choose a starting design or enter columns and rows. Press Enter or leave the field to apply a change. Changing the grid dimensions resets merges. Each cell needs at least one pixel.

1. Select **Create layout**. Tap two opposite corners of a rectangle to merge those cells into one photo. A new merge replaces any merges it touches. Tap the same cell twice to split its area. **Undo** reverses the last merge or split. For very large grids enter the first and last cell numbers in reading order.
2. Adjust spacing and enter a name. **Save layout** keeps the design in **My layouts** in this browser, even after you reload.
3. Use **Export** to download the layout as JSON. Choose **Import** in another browser and save it there to keep it. Only the name, grid dimensions, output size, spacing and merged areas are transferred. Photos, captions, filters and frame artwork stay on the original device.

Select **Open camera** for a mirrored preview. Choose a 3, 5 or 10 second timer to automatically fill the remaining spaces, or **Off** to capture one picture at a time. Pause between poses or cancel and resume later. You can also upload a batch of photos to fill empty spaces. Extra photos add rows automatically.

Select a photo to adjust the crop, retake, replace or clear it. Tap it again to deselect. The studio keeps your draft in memory when you return to the game. Reloading the page clears it. The sample pictures appear only on the welcome screen.

### Fonts and size

Open **Fonts & size** on the photo booth page. With the plain frame you can change the caption font, relative font size, weight, italic style, text color and date visibility. The caption automatically fits the available space. Select **Upload font** to use a TTF, OTF, WOFF or WOFF2 file. Uploaded fonts remain available in this tab until reload. Decorative frames have fixed lettering in their artwork.

Set **Width (px)**, **Height (px)** and **Print PPI**, then select **Apply size**. The arrow button swaps the two dimensions. For a 6 × 4 inch print, try 1800 × 1200 pixels at 300 PPI. PPI controls browser print sizing. The PNG uses the selected pixel dimensions. Custom sizes persist across preset changes and are included in saved layouts. **Reset size** restores the current layout’s defaults. The editor accepts 64–8192 pixels per side, up to 16 megapixels total, and 72–1200 PPI. Photos are cropped to fill cells. Decorative frame artwork scales to the canvas, so keep its original aspect ratio to preserve its proportions.

### Frames and export

Choose **Plain** for an editable caption and date. Choose a frame under **Layouts** to preview a decorative footer. The download buttons follow the selected built-in frame. Each is available as a transparent PNG and an editable SVG — [Salubong](public/salubong-template.svg), [Film](public/film-template.svg), [Bloom](public/bloom-template.svg), [Hearts](public/hearts-template.svg) and [Birthday](public/party-template.svg). Choose **Upload frame** for your own design. Use a 1200 × 1500 transparent PNG, SVG or WebP with a clear opening for the photos.

By default, **Save strip** downloads a 900 × 2700 PNG. **Save grid** downloads a 1200 × 1500 PNG, including for framed layouts. Empty cells export without numbers. **Print** opens the browser print dialog at 2 × 6 inches for strips and 4 × 5 inches for grids. Use actual size and disable browser headers and footers.
