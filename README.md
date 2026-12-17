# NextCheck prototype (Version A: Dashboard)

A clickable prototype of **NextCheck**, a mobile web app that helps Indian mothers who had gestational diabetes (high blood sugar in pregnancy) get their follow-up sugar test on time: 6 weeks after the birth, then every year (India's 2018 guideline).

Live: https://varun2k2.github.io/nextcheck-prototype/

## What you can try

- **Language:** English or Hindi from the dropdown on Welcome or in Settings. The Hindi is a draft and needs review by a native speaker.
- **Mother:** sign up in 3 steps (account and mobile code, baby, privacy), see Today, pick a test day, get ready for the test, add a result, see history.
- **Care team:** "Doctor or nurse? Care team log in" → create an account → make a discharge QR → "Open as the mother" to sign up from it and share with the clinic. The care team sees linked mothers, adds results and care notes.

## Prototype limits

- Made-up data only, kept in your browser (localStorage). Settings → Reset prototype data clears it.
- Google sign-in, the SMS code, reminders, calendar files and the QR picture are stand-ins: nothing is sent or scanned.
- Not medical advice. NextCheck records what the doctor said and never interprets results.

## Files

- `index.html`: the page.
- `css/`: Stitch design tokens and theme (`tokens.css`, `components.css`, `theme-stitch.css`) and the parts added for this version (`v3.css`).
- `js/i18n.js`: every word the mother sees, in English and Hindi.
- `js/core.js`: state, test rules and all shared screens, including the care team.
- `js/shell-a.js`: Version A's Today dashboard and bottom tabs.

Plain HTML, CSS and JavaScript; no build step.
