# Footy for BakkesMod

Practice four aerial drills with your own car in **offline Freeplay on Windows**. The plugin starts disabled. The [browser companion](https://cruisnn.github.io/footy/) runs independently.

## Load and fly

1. Copy `FootyPlugin.dll` into BakkesMod's `plugins` directory and [footy.set](data/footy.set) into `plugins/settings`.
2. In the BakkesMod console (F6), run `plugin load FootyPlugin`, then `cl_settings_refreshplugins` to refresh the settings list.
3. Enter offline Freeplay. Open **F2 → Plugins → Footy**, enable training and choose a drill. Turn off ball cam for a clearer view.
4. Match the arrow with your nose and the double chevron with your roof. The two parallel rails mark the underside. The wireframe turns amber as you approach, then emerald inside tolerance. Watch the bar for hold or roll progress.

While training, Footy holds the local car at the configured height, zeros translation, consumes both jumps and optionally parks the ball. Pitch, yaw, roll or boost starts the attempt. Leaving offline Freeplay cancels the session. If still enabled, Footy starts fresh on the next offline Freeplay input tick. Disable it and reset the shot to return to regular play.

| Mode | Goal |
| --- | --- |
| 0 · Cardinal Mastery | Learn the four quarter-turn attitudes in both directions. |
| 1 · Recovery Snap | Catch a seeded tumble at least 60° from the target. Retry repeats the same pose and spin. |
| 2 · DAR Flow | Hold directional roll past 0.35 and accumulate at least 60° of uninterrupted spin. Pass through the gate with combined local pitch and yaw speed below 0.85 rad/s. |
| 3 · 60s Time Attack | Score as many locks as possible in 7,200 local physics ticks. The round ends at zero and releases the car. |

Except in DAR Flow, stay inside 10° at less than 0.45 rad/s for 250 ms by default. Retry and skip break your streak and preserve the clock. Average time and efficiency count completed locks. Efficiency compares the shortest starting arc to the measured travel plus remaining error.

## Console controls

Use `footy_toggle`, `footy_retry`, `footy_skip` or `footy_reset_session`. Changing modes starts a new session. The panel exposes the same settings as these CVars.

| CVar | Default | Range |
| --- | --- | --- |
| `footy_enabled` | 0 | 0–1, session only |
| `footy_mode` | 0 | 0–3 |
| `footy_hover_height` | 700 | 200–1800 uu |
| `footy_tolerance_deg` | 10 | 1–30° |
| `footy_hold_ms` | 250 | 50–1000 ms |
| `footy_wireframe_scale` | 1.15 | 1–2 |
| `footy_show_hud` | 1 | 0–1 |
| `footy_hide_ball` | 1 | 0–1 |

## Build and test

Run from the repository root with CMake and a C++17 compiler. The portable tests need no SDK. The second test builds the production adapter against mock wrappers and drives its event and rendering callbacks.

```sh
cmake -S plugin -B .cache/footy-build -DCMAKE_BUILD_TYPE=Release
cmake --build .cache/footy-build --parallel
(cd .cache/footy-build && ctest --output-on-failure)
```

For the DLL, use x64 Visual Studio and [BakkesModSDK BM218](https://github.com/bakkesmodorg/BakkesModSDK/tree/479e8f571cf554b25f4eeb64d611dec4133edcaf). In PowerShell, point the SDK option to the directory containing `include` and `lib/pluginsdk.lib`.

```powershell
cmake -S plugin -B .cache/footy-win -A x64 "-DBAKKESMOD_SDK_DIR=C:/dev/BakkesModSDK"
cmake --build .cache/footy-win --config Release
ctest --test-dir .cache/footy-win -C Release --output-on-failure
```

The DLL is written to `.cache/footy-win/Release/FootyPlugin.dll`. The [workflow](../.github/workflows/build-bakkesmod.yml) packages it with the settings file.

## Integration notes

- The adapter assumes one local `SetVehicleInput` event per 1/120 s simulation tick. Check that the countdown matches simulation time in game. The mock tests cannot verify live event cadence, projection or the settings panel.
- UE3 car axes are +X nose, +Y right and +Z roof. Positive roll tips the roof toward +Y. Its quaternion has a negative X component for a small positive angle, so Air Roll Right requires **negative** angular velocity projected onto the nose axis.
- [BM218's CVar manager](https://github.com/bakkesmodorg/BakkesModSDK/blob/479e8f571cf554b25f4eeb64d611dec4133edcaf/include/bakkesmod/wrappers/cvarmanagerwrapper.h) accepts permission flags for notifiers only. Both callbacks check offline Freeplay before acting on bound settings. The input hook also checks local car identity.
