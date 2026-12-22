// Quest controllers through UnityEngine.XR, or mouse and keyboard. Both fill the same InputFrame, so the game can't tell.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.XR;
using Usage = UnityEngine.XR.CommonUsages;
using InputDevice = UnityEngine.XR.InputDevice;
#if ENABLE_INPUT_SYSTEM && !ENABLE_LEGACY_INPUT_MANAGER
using UnityEngine.InputSystem;
#endif

namespace Ricochet
{
    /// <summary>L stick move · R stick turn (up/down = next/previous gun, click = slide or stomp) · A jump · B homing · L stick click = dash/boost · X = reflect a bullet (or dash) · L grip+X explode · L trigger+X ride · L grip+Y orbit · Y tap = slow-mo to pick a bullet move · L grip + R stick = swap sword · hold Y or menu = menu</summary>
    public sealed class VrInput
    {
        float yHeld; bool yLong, xWas; InputDevice head, left, right; bool origin; readonly List<XRInputSubsystem> subs = new List<XRInputSubsystem>(); static readonly InputFeatureUsage<Quaternion> Pointer = new InputFeatureUsage<Quaternion>("PointerRotation");
        public bool Active => XRSettings.isDeviceActive;
        void Refresh()
        {
            if (!head.isValid) head = InputDevices.GetDeviceAtXRNode(XRNode.Head); if (!left.isValid) left = InputDevices.GetDeviceAtXRNode(XRNode.LeftHand); if (!right.isValid) right = InputDevices.GetDeviceAtXRNode(XRNode.RightHand);
            if (origin) return; SubsystemManager.GetSubsystems(subs); foreach (var s in subs) if (s.TrySetTrackingOriginMode(TrackingOriginModeFlags.Floor)) origin = true;
        }
        public void HeadPose(ref Vector3 p, ref Quaternion r)
        {
            Refresh(); if (head.TryGetFeatureValue(Usage.centerEyePosition, out Vector3 a) || head.TryGetFeatureValue(Usage.devicePosition, out a)) p = a; if (head.TryGetFeatureValue(Usage.centerEyeRotation, out Quaternion q) || head.TryGetFeatureValue(Usage.deviceRotation, out q)) r = q;
        }
        // The aim pose points where the controller points; the grip pose points along the handle.
        static void Hand(InputDevice d, ref HandInput h)
        {
            h.tracked = d.isValid; if (d.TryGetFeatureValue(Usage.devicePosition, out Vector3 p)) h.pos = p; if (d.TryGetFeatureValue(Pointer, out Quaternion a)) h.rot = a; else if (d.TryGetFeatureValue(Usage.deviceRotation, out Quaternion r)) h.rot = r;
            d.TryGetFeatureValue(Usage.grip, out float g); d.TryGetFeatureValue(Usage.trigger, out float t); h.SetAnalog(g, t);
        }
        static bool B(InputDevice d, InputFeatureUsage<bool> u) => d.TryGetFeatureValue(u, out bool v) && v;
        public void Poll(ref InputFrame f)
        {
            HeadPose(ref f.headPos, ref f.headRot); Hand(left, ref f.left); Hand(right, ref f.right); left.TryGetFeatureValue(Usage.primary2DAxis, out Vector2 l); right.TryGetFeatureValue(Usage.primary2DAxis, out Vector2 r);
            f.move = l.magnitude < 0.15f ? Vector2.zero : l; bool vert = Mathf.Abs(r.y) > 0.75f && Mathf.Abs(r.x) < 0.5f; f.turnAxis = vert || Mathf.Abs(r.x) < 0.25f ? 0 : r.x; f.turnDegrees = 0; f.sprint = true; f.slot = -1;
            bool g = f.left.grip.Held, t = f.left.trigger.Held; f.next.Set(vert && r.y > 0 && !g); f.prev.Set(vert && r.y < 0 && !g); f.swordNext.Set(vert && r.y > 0 && g); f.swordPrev.Set(vert && r.y < 0 && g); f.jump.Set(B(right, Usage.primaryButton)); f.homing.Set(B(right, Usage.secondaryButton)); 
            bool x = B(left, Usage.primaryButton), fresh = x && !xWas; xWas = x; if (!x) f.xEaten = false; f.dash.Set(x && !f.xEaten || B(left, Usage.primary2DAxisClick)); f.reflect.Pressed = fresh && !g && !t; f.explode.Pressed = fresh && g; f.ride.Pressed = fresh && t && !g;
            bool y = B(left, Usage.secondaryButton), tap = false, hold = false; if (y) { yHeld += Mathf.Min(Time.unscaledDeltaTime, 0.05f); if (yHeld > 0.5f && !yLong) yLong = hold = true; } else { tap = yHeld > 0 && !yLong; yHeld = 0; yLong = false; } f.traj.Set(tap && !g); f.orbit.Set(tap && g); f.menu.Set(hold || B(left, Usage.menuButton));
             f.slide.Set(B(right, Usage.primary2DAxisClick)); f.flip.Set(false);
        }
        public void Buzz(bool l, float amp, float secs) { if (!Active) return; var d = l ? left : right; if (d.isValid && d.TryGetHapticCapabilities(out var c) && c.supportsImpulse) d.SendHapticImpulse(0, Mathf.Clamp01(amp), secs); }
    }

    /// <summary>WASD · mouse · SPACE jump · SHIFT boost/dash · C slide, stomp or block · Q homing · LMB shoot · RMB sword (B swaps) · F grab/catch/guard · N reflect, L explode, J ride, U orbit a bullet · Z slow-mo · wheel or 1-9 guns · ESC menu. The hands really move, so hits use the same code as VR.</summary>
    public sealed class FlatInput
    {
        float pitch, swing = 1, side = 1, wheel; public float sensitivity = 1; public Vector2 mouse; public bool click; bool rmb;
        public void Poll(ref InputFrame f, float dt, bool locked)
        {
            Read(out Vector2 d, out Vector2 mv, out bool lmb, out bool r, out bool jump, out bool boost, out bool slide, out bool home, out bool grab, out bool esc, out float wh, out int slot, out int extra); if (!locked) { d = Vector2.zero; lmb = r = false; }
            pitch = Mathf.Clamp(pitch - d.y * 0.12f * sensitivity, -88, 88); f.turnDegrees = d.x * 0.12f * sensitivity; f.turnAxis = 0; f.headPos = new Vector3(0, 1.65f, 0); f.headRot = Quaternion.Euler(pitch, 0, 0); f.move = Vector2.ClampMagnitude(mv, 1); f.sprint = true;
            f.jump.Set(jump); f.dash.Set(boost); f.slide.Set(slide); f.homing.Set(home); f.menu.Set(esc); f.next.Set(wh > 0 && wheel <= 0); f.prev.Set(wh < 0 && wheel >= 0); wheel = wh; f.slot = slot; f.flip.Set(false); f.swordNext.Set((extra & 1) != 0); f.reflect.Set((extra & 2) != 0); f.explode.Set((extra & 4) != 0); f.ride.Set((extra & 8) != 0); f.orbit.Set((extra & 16) != 0); f.traj.Set((extra & 32) != 0);
            if (r && !rmb && swing > 0.7f) { swing = 0; side = -side; } rmb = r; swing = Mathf.Min(1, swing + dt / 0.26f); float s = Mathf.Clamp01(swing / 0.7f), arc = swing < 1 ? Mathf.Lerp(1, -1, s) * side : 0; bool mid = swing < 1;
            Vector3 lo = grab ? new Vector3(-0.08f, -0.1f, 0.6f) : mid ? new Vector3(arc * 0.5f, -0.1f + arc * 0.12f * side, 0.42f + 0.2f * (1 - arc * arc)) : new Vector3(-0.42f, -0.36f, 0.6f); Quaternion lr = f.headRot * (mid ? Quaternion.Euler(-10 * arc * side, arc * 65, 0) : grab ? Quaternion.identity : Quaternion.Euler(-58, -4, 0));
            f.left.pos = f.headPos + f.headRot * lo; f.left.rot = lr; f.left.tracked = true; f.left.SetAnalog(grab ? 1 : 0, 0); f.right.pos = f.headPos + f.headRot * new Vector3(0.27f, -0.25f, 0.5f); f.right.rot = f.headRot; f.right.tracked = true; f.right.SetAnalog(0, lmb ? 1 : 0);
        }
#if ENABLE_INPUT_SYSTEM && !ENABLE_LEGACY_INPUT_MANAGER
        void Read(out Vector2 d, out Vector2 mv, out bool lmb, out bool r, out bool jump, out bool boost, out bool slide, out bool home, out bool grab, out bool esc, out float wh, out int slot, out int extra)
        {
            d = mv = Vector2.zero; lmb = r = jump = boost = slide = home = grab = esc = false; wh = 0; slot = -1; extra = 0; var k = Keyboard.current; var m = Mouse.current; if (k == null || m == null) return;
            d = m.delta.ReadValue(); mouse = m.position.ReadValue(); click = m.leftButton.wasPressedThisFrame; lmb = m.leftButton.isPressed; r = m.rightButton.isPressed; wh = m.scroll.ReadValue().y;
            mv = new Vector2((k.dKey.isPressed ? 1 : 0) - (k.aKey.isPressed ? 1 : 0), (k.wKey.isPressed ? 1 : 0) - (k.sKey.isPressed ? 1 : 0)); jump = k.spaceKey.isPressed; boost = k.leftShiftKey.isPressed || k.eKey.isPressed; slide = k.cKey.isPressed; home = k.qKey.isPressed; grab = k.fKey.isPressed; esc = k.escapeKey.isPressed || k.mKey.isPressed;
            extra = (k.bKey.isPressed ? 1 : 0) | (k.nKey.isPressed ? 2 : 0) | (k.lKey.isPressed ? 4 : 0) | (k.jKey.isPressed ? 8 : 0) | (k.uKey.isPressed ? 16 : 0) | (k.zKey.isPressed ? 32 : 0);
            for (int i = 0; i < 9; i++) if (k[Key.Digit1 + i].wasPressedThisFrame) slot = i;
        }
#else
        void Read(out Vector2 d, out Vector2 mv, out bool lmb, out bool r, out bool jump, out bool boost, out bool slide, out bool home, out bool grab, out bool esc, out float wh, out int slot, out int extra)
        {
            d = new Vector2(Input.GetAxisRaw("Mouse X"), Input.GetAxisRaw("Mouse Y")) * 20; mouse = Input.mousePosition; click = Input.GetMouseButtonDown(0); lmb = Input.GetMouseButton(0); r = Input.GetMouseButton(1); wh = Input.mouseScrollDelta.y; bool K(KeyCode c) => Input.GetKey(c);
            mv = new Vector2((K(KeyCode.D) ? 1 : 0) - (K(KeyCode.A) ? 1 : 0), (K(KeyCode.W) ? 1 : 0) - (K(KeyCode.S) ? 1 : 0)); jump = K(KeyCode.Space); boost = K(KeyCode.LeftShift) || K(KeyCode.E); slide = K(KeyCode.C); home = K(KeyCode.Q); grab = K(KeyCode.F); esc = K(KeyCode.Escape) || K(KeyCode.M);
            extra = (K(KeyCode.B) ? 1 : 0) | (K(KeyCode.N) ? 2 : 0) | (K(KeyCode.L) ? 4 : 0) | (K(KeyCode.J) ? 8 : 0) | (K(KeyCode.U) ? 16 : 0) | (K(KeyCode.Z) ? 32 : 0);
            slot = -1; for (int i = 0; i < 9; i++) if (Input.GetKeyDown(KeyCode.Alpha1 + i)) slot = i;
        }
#endif
    }
}
