# The Random Hypothesis

A short interactive story about a wrong DM that turned into a good conversation. It's a single page with no build step: `index.html` plus the files in `assets/`.

**How it works:** tap the right side (or swipe left) for the next chapter, tap the left side to go back. On a computer, use the arrow keys or the side buttons.

Chapters: cover → the accident (DM thread) → field notes (tap the element tiles) → exhibit B → score as strangers → born on a Tuesday → things you love (tap the cards) → doctor's orders → don't lose hope → the longest night → lilies in the snow (3D) → a garden in every colour (3D) → conclusion.

The two 3D chapters are drawn live with [three.js](https://threejs.org) (`assets/three.module.min.js`, MIT licence in `assets/three.LICENSE.txt`). Their code is in `assets/garden3d.js` and loads only when the story gets close to them. If a phone can't run 3D, those chapters show a plain colour background instead.

## Publish it
Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)`.
The site will be at `https://migueraoui.github.io/Stranger/`.

## Edit the words
All text lives in `index.html`. The chat messages are in the `chat` array and the field notes are in the `notes` array, both inside the `<script>` near the bottom. The facts on the "things you love" cards are in the `loveFacts` array.
