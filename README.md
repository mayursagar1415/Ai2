# Animation Studio & Custom IK Editor

A full-featured, offline-capable **2D Spine Animation Studio** and **Custom Animation IK Editor** built with **React**, **Vite**, **PixiJS v8 (`8.6.6`)**, and **Spine Runtime (`@esotericsoftware/spine-pixi-v8@4.2.72`)**.

---

## Key Features

- **16:9 Multi-Layer Stage (`853.33 × 480` logical, HiDPI WebGL):** Render Spine characters, backgrounds, props, WebM/GIF overlay effects, and styled text layers with crisp vector/mesh clarity.
- **Built-In Offline Asset Library:**
  - **673** rigged Spine characters (multiple poses: Front, 3/4 Front, Side, Back)
  - **45** structure animation sets (`Action`, `Facial Expression`, `Hands`, `Legs`)
  - **761** multi-layer Scene Templates
  - **3,855** Props & Buildings (`Buildings`, `Ground`, `Sky`, `Magic`, `Blankets`, `Props`, `Digital Assets`, `Shapes`)
  - **301** animated overlay Effects (`.webm` / `.gif`)
  - **368** Music tracks & **118** Sound Effects (with inline audio preview and timeline sync)
- **Interactive Stage Controls:** Click-to-select 8-handle bounding box, drag to reposition, drag corners to scale, drag the top circle handle to rotate, and double-click any character to open the **IK Editor**.
- **Path (A-to-B) Motion Animation:** Toggle `Path` in the floating toolbar to place a Start (`A`) and semi-transparent End (`B`) pose on the canvas for smooth position, scale, and rotation interpolation during playback.
- **Custom Animation IK Editor (`Anim IK`):**
  - Drag hand, leg, body, and neck rotation IK handles directly on the character.
  - Mix IK keyframes with `Action`, `Facial`, `Hands`, and `Legs` presets on a multi-track IK timeline.
  - **FKBake (`Save to Scene`):** Bakes 30fps IK + preset animations into pure Spine FK timelines and saves them directly back onto the Studio character.
- **Multi-Scene Timeline & MP4 Export:**
  - Manage multiple scenes (`+ New Scene`), duplicate/split clips, trim clip start/end handles (`<` `>`), toggle layer visibility/lock, adjust playback speed (`0.5x`–`2x`), and scrub timecodes.
  - **Save / JSON Export** for full project files and **Render MP4** to export multi-scene animations directly to H.264 `.mp4` via FFmpeg.

---

## Prerequisites

- **Node.js** `18+` (with `npm`)
- **FFmpeg** (optional, required for **Render MP4** export — configured in `vite.config.js` at `E:\antigravity-cache\binaries\ffmpeg.exe`)

---

## Getting Started

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:5173/](http://localhost:5173/) in your browser.

3. **Build for production:**
   ```bash
   npm run build
   npm run preview
   ```

---

## How to Operate the Studio

### 1. Top Header Bar
- **Project Title:** Click the title input (`Untitled Project`) to rename your project.
- **Load 4-Min Story:** Loads the pre-built 12-scene story project (`/assets/story/samosa_story_4min.json`) with Hindi voiceovers, BGM, effects, and subtitles.
- **Anim IK:** Opens the Custom Animation IK Editor for the currently selected character.
- **Save / JSON:** Downloads the entire multi-scene project as a `.json` file.
- **Render MP4:** Renders every scene frame-by-frame from the PixiJS stage and muxes it with audio into `output_samosa_story_4min.mp4` in the project root.

### 2. Left Sidebar & Drawers
- **Character:** Search and click any of the 673 characters to add them to the current scene.
- **Media:** Upload local images (`.png`, `.jpg`, `.webp`, `.gif`), videos (`.mp4`, `.webm`), or audio (`.mp3`, `.wav`).
- **Templates:** Search and load any of the 761 full multi-layer scene templates.
- **Anim IK:** Opens the IK Editor directly for the selected character.
- **Text:** Add Heading, Dialogue Caption, or Subtitle text layers.

### 3. Center Stage & Floating Object Toolbar
When an object on the stage is selected, the floating toolbar appears above the canvas:
- **Flip:** Mirror horizontally.
- **Path:** Enable **A-to-B Motion Path**. Drag the semi-transparent ghost character to set the ending position.
- **Speed / Adjust / Props:** Quick-open the corresponding Right Inspector panel.
- **Anim IK:** Open the IK Editor for the selected character.
- **Sort:** Bring the selected layer forward in draw order.
- **Delete:** Remove the selected layer.

### 4. Right Icon Rail & Inspector
- **When a Character is selected:**
  - `Replace`: Swap the character while keeping its layer slot.
  - `Animate`: Switch Pose/Angle, select **Action** presets, select **Custom IK Animations**, or launch the **Anim IK Editor**.
  - `Control`: Mix **Facial Expression**, **Hand Part**, and **Leg Part** tracks.
  - `Speed`: Adjust animation playback speed (`0.5x`–`4x`).
  - `Transform`: Adjust `X`, `Y`, `Scale`, and `Rotation` via sliders.
  - `Adjust`: Tune `Hue`, `Saturation`, `Brightness`, `Contrast`, and `Opacity`.
  - `Transitions`: Toggle A-to-B Path motion.
- **When no object is selected (Scene Mode):**
  - `Asset Library`: Browse 3,855 buildings, props, trees, sky, ground, and shapes.
  - `Effects`: Add 301 animated overlay effects (rain, fire, magic glow, smoke, etc.).
  - `Music` & `Sounds`: Preview and add 368 music tracks and 118 sound effects to the timeline.
  - `Layers`: Inspect and select any layer in the current scene.

### 5. Bottom Multi-Track Timeline
- **Action Bar:** `Duplicate` or `Split` the selected clip at the playhead, skip to start/end, jump ±5s, Play/Pause, toggle playback speed (`0.5x`–`2x`), zoom the stage, or set scene duration (`3`–`120` seconds).
- **Scene Tabs:** Switch between scenes or click `+ New Scene` to add a new scene.
- **Track Controls:** Toggle layer visibility (eye), lock/unlock, delete, or drag the `<` `>` handles on any clip to trim its start time and duration.

### 6. Using the Custom Animation IK Editor (`Anim IK`)
1. Select a character on the stage and click **Anim IK** (or double-click the character).
2. Drag the **white/blue IK dots** (hands, feet, body root, neck rotation handle) on the canvas to pose the character.
3. Click **Add Frame** (or press keyframe controls) at different timestamps on the bottom IK timeline to create smooth interpolated motion.
4. Optionally combine `Action`, `Facial`, `Hands`, and `Legs` preset clips from the right sidebar.
5. Click **Save → Save to Scene** to bake the IK animation into a Spine FK animation and apply it directly to your character in the Studio.

---

## Project Structure

```text
REAv2/
├── assets/                          # Local cached Spine rigs, scenes, media & audio (gitignored)
├── public/assets/
│   ├── rig/                         # Character, structure, preset & asset-library JSON catalogs
│   └── story/                       # 4-minute multi-scene story JSON, voiceovers & audio mix
├── src/
│   ├── components/
│   │   ├── studio/                  # StudioHeader, StudioLeftRail, StudioStageCanvas,
│   │   │                            # StudioObjectToolbar, StudioRightInspector, StudioTimeline
│   │   ├── ActionsSidebar.jsx       # IK Editor preset actions sidebar
│   │   ├── IkCanvasViewport.jsx     # IK Editor PixiJS + Spine interactive rig viewport
│   │   ├── PlaybackControls.jsx     # IK Editor keyframe & playback pill
│   │   ├── SaveModal.jsx            # FKBake "Save to Scene" & JSON export modal
│   │   └── TimelinePanel.jsx        # IK Editor multi-track keyframe timeline
│   ├── context/
│   │   ├── StudioContext.jsx        # Multi-scene Studio state & project loader
│   │   └── IkEditorContext.jsx      # IK Editor state & rig/preset loader
│   ├── styles/
│   │   ├── studio.css               # Studio workspace styles
│   │   └── ikEditor.css             # IK Editor modal styles
│   ├── utils/
│   │   ├── spineIkHelpers.js        # Spine 3.8->4.2 compatibility, IK injection, slot deltas
│   │   └── fkBake.js                # 30fps IK-to-FK animation baker
│   ├── App.jsx                      # Studio shell & IK Editor modal integration
│   └── main.jsx                     # Entry point
├── vite.config.js                   # Local asset middleware (/local-assets/, /cdn-proxy/, /api/render-movie/*)
└── package.json
```

---

## Troubleshooting

- **Assets return 404/403:** Ensure `npm run dev` (or `npm run preview`) is running through Vite so the `/cdn-proxy/` and `/local-assets/` middleware in `vite.config.js` serves files from `assets/` and caches any missing remote assets.
- **MP4 Render fails:** Verify `E:\antigravity-cache\binaries\ffmpeg.exe` exists or update the `ffmpeg` path in `vite.config.js`.
- **OneDrive file locks during dev:** `vite.config.js` ignores `**/assets/**`, `**/_ref_assets/**`, and `**/.render_frames/**` in `server.watch.ignored` to prevent `EBUSY` file watcher errors.
