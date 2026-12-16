# Cube Flipper

A Cinnamon window switcher that puts every open window on a face of a
rotating 3D cube, instead of the flat Coverflow/Timeline carousel Cinnamon
ships by default.

## What it does

- Takes over plain **Alt+Tab** / **Shift+Alt+Tab**, the same way Cinnamon's
  own switcher claims them, so the cube is just what Alt+Tab does now.
- Also answers to **Ctrl+Alt+Tab** / **Shift+Ctrl+Alt+Tab** as a second entry
  point.
- Hold the modifier, tap Tab/Shift+Tab to spin the cube to the next/previous
  window, release to activate whichever window is facing you. Escape cancels.
  Same contract as the stock switcher — it just looks different.
- Always opens on the primary monitor, and is clipped to it, so a face never
  bleeds onto a neighboring screen on a multi-monitor setup.

## Why it exists

Cinnamon's Alt-Tab only offers flat styles (icons, thumbnails, Coverflow,
Timeline) — nothing that's actually a rotating cube. This extension doesn't
reimplement the switcher from scratch: it subclasses Cinnamon's own current
`AppSwitcher3D` (the same base class behind the built-in Coverflow/Timeline
styles), which already owns the modal keyboard grab, live window thumbnails,
background dim and cleanup. Only the cube geometry itself
(`_adaptClones`/`_selectNext`/`_selectPrevious`/`_updateList`) is new.

## Install

Grab the built package and install it:

```
sudo pacman -U cubeflipper-0.1.0-1-any.pkg.tar.zst
```

It installs to `/usr/share/cinnamon/extensions/CubeFlipper@cobra3282000/`
and drops an autostart entry (`/etc/xdg/autostart/cubeflipper-enable.desktop`)
that enables the extension in `org.cinnamon enabled-extensions` on your next
Cinnamon login — no need to open Cinnamon Settings → Extensions and flip it
on by hand. To enable it immediately without logging out:

```
/usr/lib/cubeflipper/enable-extension.sh
```

## Build from source

```
./build.sh
```

Builds `cubeflipper-<version>-<rel>-any.pkg.tar.zst` via `makepkg`.

## Known limitation

The cube's face paint order is recalculated once per Tab step rather than
every animation frame. During the ~350ms transition, a window crossing
directly behind the cube can briefly render in front when it shouldn't.
Purely cosmetic.

## Uninstall

```
sudo pacman -R cubeflipper
```

Alt+Tab reverts to Cinnamon's normal switcher on your next login.
