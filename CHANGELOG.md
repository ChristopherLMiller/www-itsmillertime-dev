# www-itsmillertime-dev

## 0.53.0

### Minor Changes

- Articles: run the two columns in screen-height rows (Chrome), add a drop cap (Chrome and Safari) and hyphenate the text
- Articles: show comments at full width below the columns
- Theme the open filter lists in browsers that support it
- Board games: flip a game's popover below the card when there is no room above, and skip rendering games that are off screen
- Animate the main menu closing, and change the sticky nav's shadow once it sticks (Chrome)
- Balance headline line breaks

### Patch Changes

- Replace the scripts behind the scroll-to-top button and gallery film strip marker with CSS, and simplify the page loading bar
- Model build logs: use `<details>`, so the text is always in the page
- Drop the obsolete masonry syntax. `grid-lanes` and the JavaScript fallback stay
- Remove the unused `Dropdown` component and anchor action

## 0.52.1

### Patch Changes

- Send security headers: HSTS, `nosniff`, no framing by other sites, a referrer policy and a permissions policy
- Only run scripts that are ours or come from a listed address (Content Security Policy). New embeds and analytics services have to be added in `vite.config.ts`
- Refuse writes from other websites, except for the share target, which requires an admin session
- Limit the contact and product request forms to 5 submissions per 10 minutes per visitor
- `/og-image`: cap the text at 80 characters, reuse recent images, and limit new ones per visitor
- Load Disqus, and the trackers it brings, only when a reader asks for comments
- Parks map: include MapLibre's worker file in the build
- Bundle the YouTube player element instead of loading it from jsDelivr
- Remove the unused Clockify endpoint. `CLOCKIFY_API_KEY` and `CLOCKIFY_WORKSPACE_ID` are no longer used

## 0.52.0

### Minor Changes

- Cache pages in memory for signed-out visitors. Any CMS change clears the cache
- Galleries: render covers on the server and leave EXIF out of the list
- Board games: cache collections, and poll while BGG prepares one instead of blocking the page
- Host fonts ourselves instead of loading them from Google
- Make no session request on signed-out visits

### Patch Changes

- Keep private albums visible when the CMS briefly fails to confirm a session
- Accept a user's role as a single string as well as a list
