#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$(realpath "$0")")"

echo "==> Building cubeflipper..."
PKGEXT='.pkg.tar.zst' makepkg --force --cleanbuild --nodeps

PKG=$(ls -1 cubeflipper-*.pkg.tar.zst 2>/dev/null | head -1 || true)

if [[ -n "$PKG" ]]; then
    echo ""
    echo "==> Done!  Package: $PKG"
    echo ""
    echo "    Install with:"
    echo "      sudo pacman -U $PKG"
else
    echo ""
    echo "==> Build finished but no .zst found -- check makepkg output above."
fi
