#!/bin/bash
# Compiles the game against the REAL Unity 6000.3.31f1 (editor, Quest player, VR packages, new input system). Needs Docker, not a Unity licence. The first run downloads 8.5 GB.
H="$(cd "$(dirname "$0")" && pwd)"; I=unityci/editor:ubuntu-6000.3.31f1-android-4.0.0; R="docker run --rm -v $H:/s:ro -v $H/../../../unity:/p:ro"
$R --entrypoint bash $I /s/compile.sh & $R --entrypoint python3 $I -W ignore /s/packages.py & wait
