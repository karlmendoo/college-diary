# 1CSD Digital Scrapbook – University of Santo Tomas

A digital scrapbook diary for Block 1CSD (University of Santo Tomas). This is a fully offline-first website that runs by simply opening `index.html` — no server required. All data is persisted using **LocalStorage** only.

## Project Structure

```
college-diary/
├── index.html          # Home page – welcome, "Our Block Memories", latest 3 entries
├── editor.html         # Scrapbook Editor – interactive canvas with drag/drop/resize/rotate
├── timeline.html       # Timeline – chronological entry display (newest first)
├── gallery.html        # Gallery – polaroid collage with lightbox
├── styles.css          # All styles – scrapbook aesthetic, paper textures, animations
├── script.js           # All logic – LocalStorage, canvas interactions, page renderers
├── assets/
│   ├── stickers/       # SVG sticker assets (star, heart, smile, flower, butterfly, camera)
│   └── images/         # User images directory (images stored as Data URLs in LocalStorage)
└── README.md
```

## How to Run Locally

1. **Download or clone** this repository.
2. **Open `index.html`** in any modern web browser (Chrome, Firefox, Safari, Edge).
3. That's it! No server, no build tools, no dependencies required.

> **Tip:** For the best experience, use a modern browser with LocalStorage enabled.

## Features

- **Home Page** — Welcome section with "Our Block Memories" and previews of the latest 3 entries
- **Scrapbook Editor** — Interactive canvas to create/edit entries with:
  - Photo upload (multiple files, stored as Data URLs)
  - Drag, drop, and reposition elements on the canvas
  - Resize (corner handles) and rotate (rotation handle) any element
  - Bring forward / send backward / delete element controls
  - Stickers (star, heart, smile, flower, butterfly, camera)
  - Decorations: tape strips, frames, doodles, editable text notes
  - Autosave of editor layout to LocalStorage
- **Timeline** — Entries displayed in chronological order (newest first), click to edit
- **Gallery** — Polaroid-style collage of all photos with lightbox

## Tech Stack

- HTML5, CSS3, Vanilla JavaScript
- LocalStorage for data persistence
- Google Fonts (optional — graceful fallback to system cursive fonts)
- No external frameworks or build tools

## Data Model

All entries are stored under the LocalStorage key `scrapbook_entries_v1` as a JSON array. See `script.js` for the full documented schema.