# The Random Hypothesis

A short interactive story about a wrong DM that turned into a good conversation. It's a single page with no build step: `index.html` plus the images in `assets/`.

**How it works:** tap the right side (or swipe left) for the next chapter, tap the left side to go back. On a computer, use the arrow keys or the side buttons.

Chapters: cover → the accident (DM thread) → field notes (tap the element tiles) → exhibit B → score as strangers (1–1) → vital signs → conclusion.

## Publish it
Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)`.
The site will be at `https://migueraoui.github.io/Stranger/`.

## Edit the words
All text lives in `index.html`. The chat messages are in the `chat` array and the field notes are in the `notes` array, both inside the `<script>` near the bottom.
