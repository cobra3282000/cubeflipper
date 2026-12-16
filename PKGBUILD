# Maintainer: cobra3282000
pkgname=cubeflipper
pkgver=0.1.0
pkgrel=1
pkgdesc="Cinnamon window switcher that puts open windows on a rotating 3D cube (Ctrl+Alt+Tab, and takes over Alt+Tab)"
arch=('any')
license=('MIT')
depends=('cinnamon')
install=cubeflipper.install
source=()
sha256sums=()

_uuid="CubeFlipper@cobra3282000"

package() {
    # Extension files -> system-wide Cinnamon extensions directory
    install -Dm644 "$startdir/$_uuid/metadata.json" \
        "$pkgdir/usr/share/cinnamon/extensions/$_uuid/metadata.json"
    install -Dm644 "$startdir/$_uuid/extension.js" \
        "$pkgdir/usr/share/cinnamon/extensions/$_uuid/extension.js"

    # Auto-enable script
    install -Dm755 "$startdir/enable-extension.sh" \
        "$pkgdir/usr/lib/cubeflipper/enable-extension.sh"

    # XDG autostart entry -- fires on every Cinnamon login, no-ops if already enabled
    install -Dm644 "$startdir/cubeflipper-enable.desktop" \
        "$pkgdir/etc/xdg/autostart/cubeflipper-enable.desktop"
}
