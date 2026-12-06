# LODESTAR

**VIT-Stellar Web & Tech Junior Core Recruitment · Round 1 · Task 3: Event-Themed Game**
**Event theme:** Celestial Dive (overnight stargazing)

> *the way home is written in starlight*

A wormhole folds the ship in half and drops the astronaut **ARK-7** on a world with no name. The suit has air for a while. The navigator, **WREN**, survived inside the wrist unit. The only map left is the sky.

LODESTAR is a browser game about reading the stars to get home. Across five sectors you rebuild a beacon network, solve star riddles and plot fuel-efficient jumps. Earth gets closer each time, and your oxygen keeps running down. Under the story it is built on graph algorithms (Prim's, Kruskal's, Dijkstra's) and two linear data structures (a stack and a queue).

![Title screen](screenshots/01-title.jpg)

## How to play

The journey is **5 sectors**. Each one is either a relay or a route.

| Sector type | What you do | The idea underneath |
| --- | --- | --- |
| **Relay** (I, III, V) | Link every relay star into one network so the beacon reaches all of them, spending the least light. | Minimum spanning tree |
| **Route** (II, IV) | A riddle names the gate star. Hover stars to read the archive and click the one it means. Then jump star to star to reach it for the least fuel. | Shortest path |

- Every lane between two stars shows its **cost**. Haze makes some short lanes expensive, so the obvious answer is often wrong.
- **O₂** is your life bar. Every sector uses 5%, wasteful answers use more, and wrong riddle guesses cost 4% each. At 0% the signal dies and the run ends.
- After each sector, ask **WREN** to replay the same sky with **Prim's**, **Kruskal's** or **Dijkstra's** algorithm, step by step, with a log that explains every decision.
- Score per sector: `round(100 × minimum cost ÷ your cost)`, **+50** for a perfect answer, and **+30** for solving a riddle on the first try. The maximum is 810.
- End ranks: *Lodestar* (95%+), *Navigator*, *Drifter*, *Lucky One*. Your best run is saved in the browser.

### Controls

| Action | Mouse / touch | Keyboard |
| --- | --- | --- |
| Lay or cut a lane (relay) | Click a star, then a neighbouring star | – |
| Identify the gate (route) | Click the star the riddle describes | – |
| Jump (route) | Click the next neighbouring star | – |
| Read a star's archive entry | Hover the star | – |
| Pop the last move off the nav stack | **Pop**, or click the last route star again | `U` / `Backspace` |
| Clear all moves | **Clear** | `C` |
| Transmit your answer | **Transmit** | `Enter` |
| Next sector | **Next sector** | `N` |
| Pause or play WREN's replay | **Pause / Play** | `Space` |
| Step through the replay | **Step** | `→` |
| Skip a radio line | Click the radio box | `Space` |
| Sound on or off | ♪ button | `M` |
| Back to the title screen | ✕ button | `Esc` |

## Where the data structures are

| Structure | Where | Why it fits |
| --- | --- | --- |
| **Weighted graph** | `js/graph.js` | Stars are nodes and lanes are weighted edges. Each sky is random but always connected, and lanes never cross or graze another star. |
| **Stack (LIFO)** | `js/structures.js` → WREN's *nav memory* | Every lane laid or jump made is pushed. **Pop** undoes the most recent move, exactly like backtracking. The HUD shows the stack with its top marked. |
| **Queue (FIFO)** | `js/structures.js` → *the way home* | The five sectors wait in a queue. Clearing the front sector dequeues it and the next one moves to the front, and Earth's distance drops. The radio also uses a queue, so messages play in the order they arrive. |
| **Disjoint set (union-find)** | `js/algorithms.js` | Kruskal's uses it to check whether a lane would close a loop. |

### The algorithms

All three live in `js/algorithms.js`. Each returns its answer **plus a list of steps**, and the game replays those steps on the sky.

- **Prim's** (`primMST`) grows one tree from a starting star. Each turn it takes the cheapest lane crossing the frontier, shown in violet. It is O(V·E), chosen for readability. The game also uses it to find the minimum cost for scoring.
- **Kruskal's** (`kruskalMST`) sorts every lane by cost and keeps each one unless union-find says it would close a loop. Skipped lanes flash red.
- **Dijkstra's** (`dijkstra`) repeatedly settles the unvisited star with the smallest known distance, then relaxes its lanes. Live distance labels float above every star. It uses a linear scan instead of a heap (O(V²)), which is simple and fast for 12 stars. The route is rebuilt by walking back from the gate.

## Tech stack

- **HTML5 Canvas** for all the art: the sky, nebulae, terrain, crystals, the astronaut and Earth are painted in code. There are no image files.
- **Plain JavaScript (ES2020)**: no frameworks, no libraries, no build step.
- **CSS** for the HUD, glitch titles, film grain and scanlines.
- **Web Audio API** for sound: a breathing synth drone and UI blips, all synthesised.
- **Fonts:** Cormorant Garamond, Space Mono and Space Grotesk, stored locally in `assets/fonts/` so the game works offline.

## Prerequisites

- A modern desktop browser: Chrome, Edge or Firefox (current versions), or Safari 16 or newer.
- Optional: Python 3 or Node.js, only if you prefer serving the files over HTTP.

## Run it

```bash
git clone https://github.com/izaenha18/lodestar.git
cd lodestar
```

Then either:

- **Open the file:** double-click `index.html`. It uses plain `<script>` tags rather than ES modules, so it runs straight from `file://`.
- **Or serve it locally:**

  ```bash
  python3 -m http.server 8000
  # open http://localhost:8000
  ```

The game fills the window at a 16:9 ratio. Sound starts when you open a menu item or begin the game, and `M` mutes it.

## Project structure

```
index.html            Screens: title, HUD, endings, modal
css/style.css         Look and feel: HUD panels, glitch text, grain, scanlines
assets/fonts/         Local font files + fonts.css
js/data.js            Story: sectors, radio lines, star lore, riddles
js/structures.js      Stack and Queue classes
js/graph.js           Random sky generation (stars, lanes, costs, connectivity)
js/algorithms.js      Prim's, Kruskal's (union-find), Dijkstra's, each with replay steps
js/scene.js           Procedural art: sky, nebula, terrain, astronaut, Earth, particles
js/audio.js           Synthesised sound
js/game.js            Game state, sector flow, input, HUD, drawing
screenshots/          Images for this README
```

## Verify it works

1. Open the game. The title screen shows a galaxy over an alien ridge, ARK-7 with a targeting frame, a running mission clock, and the menu.
2. Open **Mission brief** and **Star archive**, then close them with `Esc`.
3. **Begin descent.** Sector I is a relay. Press **Transmit** before linking everything: WREN says how many pieces the network is in.
4. Lay lanes until everything is linked. Each move appears on top of the nav stack, and **Pop** removes the top one. Transmit to see your score, efficiency and O₂ cost.
5. Press **Prim's**, then **Kruskal's**. Both finish with the same total, which equals the "minimum" shown.
6. Go to the **Next sector**. The bottom queue strikes out sector I, moves II to the front, and Earth's distance drops from 1,284 to 902 ly.
7. In the route sector, hover stars to read them and click a wrong one: O₂ drops by 4%. Click the right one to lock the gate, plot a route and transmit. **Dijkstra's** ends with the same cost as the minimum.
8. Finish all five sectors to reach the **HOME** ending. Or keep transmitting wasteful answers until O₂ hits 0% to see **SILENCE**. Both screens offer **Fly again**.

The logic was also checked with a script over 3,000 random skies of 7 to 12 stars. Prim's and Kruskal's always agreed with n − 1 lanes, Dijkstra's always matched a Bellman–Ford brute-force check, and the Stack and Queue behaved as LIFO and FIFO. A full scripted playthrough (a perfect run and a losing run) finished with no console errors.

## Screenshots

| Relay sector | Riddle: hover to read the archive |
| --- | --- |
| ![Relay](screenshots/02-relay.jpg) | ![Riddle](screenshots/03-riddle.jpg) |

| Plotting a route (nav stack on the right) | WREN replays Prim's |
| --- | --- |
| ![Route](screenshots/04-route.jpg) | ![Prim replay](screenshots/05-prim-replay.jpg) |

| WREN replays Dijkstra's | Home |
| --- | --- |
| ![Dijkstra replay](screenshots/06-dijkstra-replay.jpg) | ![Ending](screenshots/07-home.jpg) |

![Signal lost](screenshots/08-signal-lost.jpg)

## Known limitations

- Desktop first. It works with touch, but on a phone in portrait the 16:9 stage is small. Landscape is better.
- Skies are random, so two runs are never the same, but there is no seed to replay an exact sky.
- The replay speed is fixed. Use Pause and Step to go slower.
- Prim's replay always starts from the first star in the list.
- `backdrop-filter` and canvas `filter` are not supported in some older browsers. The game still works there, with slightly less soft visuals.

## Credits

- **Design, code and story:**Sneha.[@izaenha18](https://github.com/izaenha18)
- **AI assistance:** built with help from Claude (Anthropic), an AI assistant, for code, procedural art and writing. Sneha directed the concept, design and story, and reviewed and tested the game and code.
- **Fonts:** [Cormorant Garamond](https://fonts.google.com/specimen/Cormorant+Garamond), [Space Mono](https://fonts.google.com/specimen/Space+Mono) and [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk), all under the SIL Open Font License 1.1.
- **Star facts:** public astronomy references (distances and facts rounded).
- **Algorithms:** R. C. Prim (1957), J. B. Kruskal (1956) and E. W. Dijkstra (1959), as presented in *Introduction to Algorithms* (CLRS).
- **Visual mood:** inspired by neon synthwave and cyberpunk night-sky art. All artwork in the game is drawn in code, and no outside images are used.
