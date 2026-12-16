#!/bin/bash
# Adds CubeFlipper to Cinnamon's enabled extensions list if not already there.
# Runs at login via /etc/xdg/autostart -- safe to run multiple times.

UUID="CubeFlipper@cobra3282000"

# Only run inside a Cinnamon session
[ "$XDG_CURRENT_DESKTOP" = "X-Cinnamon" ] || exit 0

current=$(gsettings get org.cinnamon enabled-extensions 2>/dev/null)

# Nothing to do if already enabled
[[ "$current" == *"$UUID"* ]] && exit 0

if [[ "$current" == "@as []" || "$current" == "[]" ]]; then
    gsettings set org.cinnamon enabled-extensions "['${UUID}']"
else
    # Trim trailing ] and append our entry
    gsettings set org.cinnamon enabled-extensions "${current%]}, '${UUID}']"
fi
