using UnityEngine;

namespace Ricochet
{
    /// <summary>Edge-detecting button. Call Set() once per frame with the raw state.</summary>
    public struct ButtonState
    {
        public bool Held, Pressed, Released;
        public void Set(bool now) { Pressed = now && !Held; Released = !now && Held; Held = now; }
    }

    public struct HandInput
    {
        public Vector3 pos; public Quaternion rot; public bool tracked;   // play-space local
        public ButtonState grip, trigger;
        public void SetAnalog(float g, float t) { grip.Set(grip.Held ? g > 0.35f : g > 0.6f); trigger.Set(trigger.Held ? t > 0.35f : t > 0.6f); }
    }

    /// <summary>One frame of player intent, whatever device it came from.</summary>
    public struct InputFrame
    {
        public Vector3 headPos; public Quaternion headRot; public HandInput left, right; public Vector2 move; public float turnAxis, turnDegrees; public bool sprint;
        public ButtonState jump, dash, homing, slide, next, prev, menu, map, flip, swordNext, swordPrev, reflect, explode, ride, orbit, traj; public int slot; public bool xEaten;   // xEaten: this X press was a bullet move, so it is not a dash
        public static InputFrame Default => new InputFrame { headPos = new Vector3(0, 1.65f, 0), headRot = Quaternion.identity, slot = -1 };
    }
}
