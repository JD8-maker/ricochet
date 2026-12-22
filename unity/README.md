# RICOCHET for Unity

The same game as the web version, rebuilt in C#: 22 maps, 16 fighters, every gun and sword, sky duels, boss fights, royale, explore mode and the story.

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
- **Not tested yet:** the real Unity Editor, the shaders on a real graphics card, the Quest build, and the feel in VR.

If something is red in the **Console** window, copy the first red line. That is the one that matters.

## Where things are

| Folder | What |
| --- | --- |
| `Assets/Ricochet/Scripts/Core` | The game itself: movement, combat, bots, modes. |
| `Assets/Ricochet/Scripts/Game` | Drawing, sound, menu, controls. |
| `Assets/Ricochet/Scripts/Editor` | The RICOCHET menu. |
| `Assets/Ricochet/Resources` | Maps, fighters, guns and story, exported from the web game. |
| `../tools/unity-export` | The exporter and the test rigs. Changed a map in the web game? Run `node tools/unity-export/export.js` again. |
