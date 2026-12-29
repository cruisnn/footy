# Footy

**PC** · [BakkesMod plugin](plugin/) for offline Freeplay. **Console or browser** · [Open the companion](https://cruisnn.github.io/footy/). The guide below covers the companion.

Practice aerial car control in a stationary hover. Match the gold car to the hologram, with the nose along the arrow and the roof toward the double chevron. The white hood marking points forward. Orange strips mark the dark underbody. The ghost turns from cyan through amber to emerald. Hold the full attitude within **10°** below **0.45 rad/s** for **0.25 seconds** to lock. The next target appears immediately.

![Footy in Cardinal Mastery](docs/preview.png)

## First flight

Tap **E** for roughly 190 ms, then let the car coast into Right Side. Countersteer with **Q** if you overshoot. Time starts with your first flight input. Use the top-left mode menu to switch drills and the gear to tune your controls. Pause to inspect session stats or restart.

| Drill | Goal |
| --- | --- |
| Cardinal Mastery | Roll through Hood, Right Side, Inverted and Left Side in both directions. |
| Recovery Snap | Catch a randomized orientation and angular velocity. Targets include nose-up and reversed heading. |
| DAR Flow | Hold either directional air roll. Steer through two introductory roll gates, then follow changing pitch and yaw. |
| 60s Time Attack | Maximize locks in 7,200 simulation ticks. The daily best stays in this browser, keyed to local date. |

DAR Flow requires at least 60° of uninterrupted roll in the commanded direction, less than 10° full attitude error and under 0.85 rad/s of combined pitch and yaw. Passing through counts immediately. At 5.5 rad/s a 20° window lasts about 63 ms, so the regular dwell would prevent continuous spins.

Average time covers completed attempts in milliseconds. Efficiency is the mean shortest starting arc divided by traveled arc plus remaining error for each lock, capped at 100%. Retry and skip break a streak. Neither resets the Time Attack clock.

## Controls

| Action | Keyboard | Xbox | PlayStation |
| --- | --- | --- | --- |
| Nose down / up | W / S | Left stick up / down | Left stick up / down |
| Yaw left / right | A / D | Left stick | Left stick |
| Air roll left / right | Q / E | LB / RB | L1 / R1 |
| Free air roll | Shift + A / D | X + stick | Square + stick |
| Boost effects | Space | B | Circle |
| Cycle camera | C | Y | Triangle |
| Retry target | R | A | Cross |
| Skip | N | View | Create |
| Pause | Esc | Menu | Options |

On localhost or HTTPS, press a controller button to expose it to the browser. Footy polls the first connected pad through the Web Gamepad API. Standard Xbox and DualSense layouts share button indices. Use **Settings → Controller** to switch sticks or assign buttons. The Keyboard tab works the same way. Conflicting assignments swap. Escape cancels capture. Audio starts after the browser permits playback following interaction.

Drag the virtual stick or hold a DAR button on touchscreens. Fixed Hover keeps the horizon level as the car rotates. Use Car-Follow Rear for a body-relative view, or drag the arena in Free Orbit. The default field of view is 110° horizontally on widescreen displays. Narrow screens adapt the framing.

## Rotation model

The 120 Hz kernel in [src/physics.js](src/physics.js) uses the coefficients and average-rate update from [Smish’s aerial control analysis](https://www.smish.dev/rocket_league/aerial_control/). The implementation models rotation only. Boost adds jet effects and sound while position stays fixed.

With full input from rest on a single axis, the first tick at or beyond 180° is the same in both directions.

| Local axis | Torque | Damping | First 180° tick | Time |
| --- | ---: | ---: | ---: | ---: |
| Roll | −36.07956616966136 | −4.47166302201591 | 81 | 675 ms |
| Pitch | −12.14599781908070 | −2.798194258050845 | 96 | 800 ms |
| Yaw | 8.91962804287785 | −1.886491900437232 | 106 | 883.33 ms |

- Three.js local +X points right, +Y through the roof and −Z through the nose. Pulling down raises the nose. Right yaw turns clockwise from above. Left roll lowers the left wing.
- Roll always uses full damping. Pitch and yaw each scale damping by `1 − |input|`, including during reversals. Half input gives half damping, and full input removes damping on that axis.
- The integrator clamps total speed to 5.5 rad/s, applies a unit quaternion increment from the mean angular rate, and re-expresses velocity in the rotated body frame. Error is `2 acos(min(1, |q · target|))`.
- Cross mode removes and rescales the inner deadzone independently on each axis. Circular mode rescales magnitude and preserves direction before sensitivity. Defaults are 0.08 and 1.40, with each output limited to [−1, 1]. DAR permits yaw and roll together. Free roll routes horizontal stick to roll.

## Run and verify

Use Node 22.12+ and a WebGL 2 browser.

```sh
npm ci
npm run dev
```

```sh
npm test
npm run build
npx playwright install --only-shell chromium
npm run test:browser
# Optional real-time expiry and restart check
FOOTY_FULL_TIMER=1 npm run test:browser
```

The Node suite exercises the production integrator, camera, input functions and drill logic directly. The browser suite serves the production build at a repository subpath, drives real keyboard and pointer events, checks browser errors, and refreshes the [1440 × 900 desktop preview](docs/preview.png) and [390 × 844 mobile preview](docs/preview-mobile.png). Physical controller behavior still needs a hardware pass.

## GitHub Pages

1. Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions** on the destination repository.
2. Push this repository’s `main` branch or run **Deploy Footy** manually from Actions.
3. The [workflow](.github/workflows/pages.yml) installs locked dependencies, tests, builds and deploys `dist/`. The deployment reports the site URL. Vite uses relative asset URLs, so project paths such as `/footy/` work without editing the config.

For another static host, publish the contents of `dist/`. Run `npm run preview` to check the build locally. Fonts, textures, game code and Three.js ship together. See [GitHub’s custom Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

## Art and credits

The 118 × 84 × 36 car, wireframe, arena, visual effects and audio cues are original to this trainer. The interface uses Lucide icons, Inter and Barlow. Footy is an independent practice tool with no affiliation with Psyonix or Epic Games.

<details>
<summary>Skyline generation prompt</summary>

Built-in ImageGen, saved as [public/dusk.webp](public/dusk.webp).

Create a 3:1 ultra-wide panoramic sky texture for a polished original 3D futuristic aerial racing stadium game. No foreground at all. The scene is a dreamy high-altitude blue hour over a distant futuristic city and mountain valley. 78% of the image height is sky. Cool deep midnight ultramarine blue at the top with a few pinprick stars, becoming a rich luminous soft cobalt to periwinkle gradient and thin wispy painterly lavender, mauve and peach clouds near the horizon only. Faint warm coral glow low along the right horizon. Middle of frame very open and quiet. Hero skyline clusters of sleek, elegant, crystalline blue art deco sci-fi skyscrapers with fine glowing windows and delicate spires on the left and right thirds in the lower quarter, misty layers of distant mountains and smaller buildings in the middle valley, fading into soft atmospheric haze. Architecture reaches at most one third of the image height. Crisp premium stylized 3D game environment matte painting, rich atmospheric depth. No foreground objects, no stadium, no cars, no logos, no text, no moon, no sun, no interface.

</details>
