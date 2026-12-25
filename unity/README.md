# RICOCHET for Unity

The same game as the web version, rebuilt in C#: 22 maps, 16 fighters, every gun and sword, sky duels, boss fights, royale, explore mode and the story.

## Screenshots

These are drawn by the test renderer in `tools/unity-export/eyes`, which runs the real game code and copies the shaders. They are **not** captures from Unity itself, so expect small differences.

| | |
| --- | --- |
| ![Katana hit](screenshots/katana.png) | ![Flamebrand](screenshots/flamebrand.png) |
| ![Sword pickups](screenshots/swords.png) | ![Ground pound](screenshots/ground-pound.png) |
| ![Reflecting a rocket](screenshots/reflect.png) | ![Boss fight](screenshots/boss.png) |
| ![Sky map](screenshots/map-sky.png) | ![City map](screenshots/map-city.png) |
| ![Rapids map](screenshots/map-rapids.png) | ![Space map](screenshots/map-space.png) |
| ![Glasshouse map](screenshots/map-glasshouse.png) | ![Menu](screenshots/menu.png) |

## Swords and bullet moves

| Move | Quest | Keyboard |
| --- | --- | --- |
| Hit (sword or fist) | Swing your left hand, no button | F |
| Swap sword | Left grip + right stick up/down | B |
| Guard | Hold left grip with a sword | |
| Reflect an incoming bullet | X | N |
| Blow a bullet up | Left grip + X | L |
| Ride a bullet | Left trigger + X | J |
| Orbit a bullet around you | Left grip + Y | U |
| All moves, in slow motion | Tap Y | Z |
| Ground pound | Click the right stick in the air | C in the air |

You start with fists. Touch a floating sword to keep it.

## Play it on your computer (no headset)

1. Install **Unity Hub**, then **Unity 6.3 LTS** (any 6000.3 version). If you own a Quest, also tick **Android Build Support** and everything under it.
2. Get this repo: on GitHub press **Code > Download ZIP** and unzip it.
3. Unity Hub > **Add > Add project from disk** > pick the **`unity`** folder (not the folder around it). Open it. If it asks about a slightly different version, say yes. The first open is slow.
4. Press **Play** at the top.

WASD moves, the mouse looks, left click shoots, right click swings. The CONTROLS page in the menu has the rest.

## Put it on a Quest

1. Turn on **developer mode** for the headset in the Meta Horizon phone app. Plug it into the computer and accept **Allow USB debugging** inside the headset.
2. In Unity's top menu: **RICOCHET > 1. Set up for Quest**. It downloads the VR packages and changes the settings. If Unity asks to restart, let it.
3. **RICOCHET > 2. Build and run on Quest**. The first build takes a long time.

The game lands in the headset's library under **Unknown Sources**. The file is `unity/Builds/ricochet.apk`.

## What has and hasn't been tested

- Tested outside Unity: the game rules on every map, and the real menu, camera and drawing code running against a small imitation of Unity.
- Compiled with no errors against the real Unity 6000.3.31f1: the game, the RICOCHET menu, the Quest player code, and the Quest setup with its real VR packages (`tools/unity-export/real/run.sh`).
- **Not tested yet:** actually running it in the Unity Editor, the shaders on a real graphics card, the finished Quest build, and the feel in VR.

If something is red in the **Console** window, copy the first red line. That is the one that matters.

## Where things are

| Folder | What |
| --- | --- |
| `Assets/Ricochet/Scripts/Core` | The game itself: movement, combat, bots, modes. |
| `Assets/Ricochet/Scripts/Game` | Drawing, sound, menu, controls. |
| `Assets/Ricochet/Scripts/Editor` | The RICOCHET menu. |
| `Assets/Ricochet/Resources` | Maps, fighters, guns and story, exported from the web game. |
| `../tools/unity-export` | The exporter and the test rigs. Changed a map in the web game? Run `node tools/unity-export/export.js` again. |
