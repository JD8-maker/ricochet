// The plot, the rivals and the 22 hidden tapes. Text comes from js/story-data.js through tools/unity-export.
using System;
using System.Collections.Generic;
using System.IO;

namespace Ricochet
{
    public sealed class CastEntry { public string id, rival, want, line, beef; public string[] arc; }
    public sealed class Tape { public string map, who, text; }
    public sealed class Story
    {
        public string[] premise; public string ending; public readonly Dictionary<string, CastEntry> cast = new Dictionary<string, CastEntry>(); public readonly List<Tape> tapes = new List<Tape>(); public readonly HashSet<string> found = new HashSet<string>(); public Action save;
        public static Story Load(byte[] d)
        {
            var s = new Story(); using var r = new BinaryReader(new MemoryStream(d)); s.premise = Arr(r); s.ending = r.ReadString(); int n = r.ReadInt32();
            for (int i = 0; i < n; i++) { var c = new CastEntry { id = r.ReadString(), rival = r.ReadString(), want = r.ReadString(), line = r.ReadString(), beef = r.ReadString(), arc = Arr(r) }; s.cast[c.id] = c; }
            n = r.ReadInt32(); for (int i = 0; i < n; i++) s.tapes.Add(new Tape { map = r.ReadString(), who = r.ReadString(), text = r.ReadString() }); return s;
        }
        static string[] Arr(BinaryReader r) { var a = new string[r.ReadInt32()]; for (int i = 0; i < a.Length; i++) a[i] = r.ReadString(); return a; }
        public int ArcOpen => 1 + (found.Count >= 6 ? 1 : 0) + (found.Count >= 14 ? 1 : 0);
        public Tape TapeFor(string map) => tapes.Find(t => t.map == map);
        public CastEntry Get(string id) => cast.TryGetValue(id, out var c) ? c : null;
        public bool Rivals(string a, string b) => Get(a)?.rival == b || Get(b)?.rival == a;
    }
}
