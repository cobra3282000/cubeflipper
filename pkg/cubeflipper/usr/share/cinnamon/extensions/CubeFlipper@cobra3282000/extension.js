/*
 * CubeFlipper: a window (task) switcher that puts each open window on a
 * face of a rotating 3D cube. Takes over plain Alt+Tab / Shift+Alt+Tab (the
 * same way the stock switcher does it, via setBuiltinHandler), and also
 * answers to Ctrl+Alt+Tab / Shift+Ctrl+Alt+Tab as a second entry point.
 * Always opens on the primary monitor, and is clipped to it so a face never
 * paints past its edge onto a neighboring screen.
 *
 * This does not reimplement the switcher: it subclasses Cinnamon's own
 * current AppSwitcher3D (the same base class behind the built-in Coverflow
 * and Timeline styles, js/ui/appSwitcher/appSwitcher3D.js), which already
 * owns the modal keyboard grab, live window thumbnails, background dim and
 * cleanup. Only the face geometry below (_adaptClones/_selectNext/
 * _selectPrevious/_updateList) is new; everything else is inherited,
 * unmodified, from code already running on this system.
 */

const Clutter = imports.gi.Clutter;
const Cinnamon = imports.gi.Cinnamon;
const Meta = imports.gi.Meta;
const Main = imports.ui.main;
const AppSwitcher3D = imports.ui.appSwitcher.appSwitcher3D;

const NEXT_KEY = "cubeflipper-next";
const PREV_KEY = "cubeflipper-previous";
const NEXT_BINDING = "<Control><Alt>Tab";
const PREV_BINDING = "<Shift><Control><Alt>Tab";

const ANIMATION_TIME = 350; // ms
const FACE_SCALE = 0.5; // fraction of monitor width used for the cube's radius

// Maps an angle to (-180, 180]. Used only for paint order, never fed back
// into rotation_angle_y itself (see _updateList for why).
function normalizeAngle(angle) {
    let a = ((angle % 360) + 360) % 360;
    return a > 180 ? a - 360 : a;
}

function CubeSwitcher() {
    this._init.apply(this, arguments);
}

CubeSwitcher.prototype = {
    __proto__: AppSwitcher3D.AppSwitcher3D.prototype,

    _init: function (binding, reversed) {
        this._cubeReversed = reversed === true;
        this._cubeRotation = 0;
        AppSwitcher3D.AppSwitcher3D.prototype._init.call(this, binding);

        // Never let a face paint past the monitor it opened on.
        this.actor.clip_to_allocation = true;
    },

    // Always the primary monitor, regardless of alttab-switcher-enforce-
    // primary-monitor (which also governs the stock switcher, and could be
    // changed independently of this extension).
    _updateActiveMonitor: function () {
        this._activeMonitor = Main.layoutManager.primaryMonitor;
        return this._activeMonitor;
    },

    // A maximized/fullscreen window with nothing else to composite over is
    // unredirected by Mutter straight to the screen, so its compositor
    // texture goes stale -- which is what a blank cube face actually is.
    // Neither AppSwitcher3D nor AppSwitcher disables that, unlike every
    // other live-thumbnail effect in Cinnamon (overview, expo, osdWindow,
    // closeDialog, workspaceAnimation), so it is done here instead, bracketed
    // around exactly the one _show/_hide pair the base class's own destroy()
    // guarantees per switcher instance.
    _show: function () {
        Meta.disable_unredirect_for_display(global.display);
        AppSwitcher3D.AppSwitcher3D.prototype._show.call(this);
    },

    _hide: function () {
        Meta.enable_unredirect_for_display(global.display);
        AppSwitcher3D.AppSwitcher3D.prototype._hide.call(this);
    },

    // binding.is_reversed() only reflects real gsettings-schema bindings
    // correctly for the ones the stock switcher already registers; the
    // Ctrl+Alt+Tab entry point is a plain custom keybinding, which does not
    // support it at all. So direction is tracked explicitly instead (set by
    // the extension's enable(), from whichever entry point was pressed).
    _selectInitial: function () {
        if (this._gestureDriven) {
            this._select(this._currentIndex);
        } else if (this._cubeReversed) {
            this._previous();
        } else {
            this._next();
        }
    },

    // The base class only recognizes Tab/Shift+Tab as a repeat of the exact
    // gsettings-schema keybinding that opened it, which a custom keybinding
    // never matches. So Tab is handled directly here, the same way the base
    // class already handles the plain arrow keys.
    _keyPressEvent: function (actor, event) {
        let symbol = event.get_key_symbol();
        if (symbol === Clutter.KEY_Tab || symbol === Clutter.KEY_ISO_Left_Tab) {
            let modifiers = Cinnamon.get_event_state(event);
            if (this._checkSwitchTime()) {
                if (modifiers & Clutter.ModifierType.SHIFT_MASK)
                    this._previous();
                else
                    this._next();
            }
            return true;
        }
        return AppSwitcher3D.AppSwitcher3D.prototype._keyPressEvent.call(this, actor, event);
    },

    // Called once by the base class's _createList(), and again if the user
    // switches workspace mid-switch (which rebuilds the window list).
    _adaptClones: function () {
        let monitor = this._activeMonitor;
        let n = this._previews.length;

        this._cubeRotation = 0;
        this._centerX = monitor.width / 2;
        this._centerY = monitor.height / 2;

        if (n < 2) {
            this._faceAngle = 0;
            this._centerDepth = 0;
        } else {
            this._faceAngle = 360 / n;
            let faceWidth = monitor.width * FACE_SCALE;
            this._centerDepth = (this._faceAngle < 180)
                ? (faceWidth / 2) / Math.tan(this._faceAngle * 0.5 * Math.PI / 180)
                : faceWidth / 2;
        }

        for (let i = 0; i < n; i++) {
            let preview = this._previews[i];
            preview._cubeBaseAngle = i * this._faceAngle;
            // The base switcher classes anchor each preview by its own
            // center (anchor_gravity CENTER) so x/y means "my center goes
            // here". That doesn't combine predictably with pivot_point for
            // the 3D rotation below, so it is reset to a plain top-left
            // anchor here and centering is done explicitly in _updateList.
            preview.set_anchor_point(0, 0);
            preview.set_pivot_point(0.5, 0.5);
            preview.pivot_point_z = -this._centerDepth;
        }
    },

    _selectNext: function () {
        this._currentIndex = (this._currentIndex + 1) % this._windows.length;
        this._cubeRotation -= this._faceAngle;
        this._updateList();
    },

    _selectPrevious: function () {
        this._currentIndex = (this._currentIndex - 1 + this._windows.length) % this._windows.length;
        this._cubeRotation += this._faceAngle;
        this._updateList();
    },

    // `_cubeRotation` only ever grows or shrinks by one face's worth of
    // angle per step; each face's target angle (baseAngle + cubeRotation) is
    // never wrapped. That is deliberate: wrapping it to normalizeAngle()
    // before easing would make Clutter interpolate the long way around
    // whenever a face crossed the +-180 seam. normalizeAngle() is only used
    // below, on the already-computed target, to pick paint order.
    _updateList: function (_unused) {
        let previews = this._previews;
        if (!previews || previews.length === 0)
            return;

        let targets = previews.map(preview => preview._cubeBaseAngle + this._cubeRotation);

        previews.forEach((preview, i) => {
            preview.ease({
                x: this._centerX - preview.target_width / 2,
                y: this._centerY - preview.target_height / 2,
                rotation_angle_y: targets[i],
                // _createList() (base class) starts a minimized window's
                // preview at opacity 0 and never raises it again on its own;
                // the stock Coverflow/Timeline switchers only avoid a
                // permanently blank face because their own _updateList()
                // unconditionally sets opacity: 255 every time it repositions
                // a preview, same as here.
                opacity: 255,
                duration: ANIMATION_TIME,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            });
        });

        // Clutter has no depth buffer here, so paint order is depth order:
        // the face closest to edge-on/behind must be painted first. Judged
        // once at the start of the step, from the target angle; during the
        // ~350ms transition this can be briefly imprecise for whichever face
        // is crossing the +-90 degree mark, which is a minor cosmetic
        // tradeoff for not re-sorting every frame.
        let order = previews.map((preview, i) => i);
        order.sort((a, b) => Math.abs(normalizeAngle(targets[b])) - Math.abs(normalizeAngle(targets[a])));
        order.forEach((i, k) => this.previewActor.set_child_at_index(previews[i], k));
    },
};

function CubeFlipperExtension() {
}

CubeFlipperExtension.prototype = {
    _switcher: null,

    _open: function (binding, reversed) {
        if (this._switcher && !this._switcher._destroyed) {
            if (reversed)
                this._switcher._previous();
            else
                this._switcher._next();
            return;
        }
        this._switcher = new CubeSwitcher(binding, reversed);
    },

    // Restores the stock switcher (whatever alttab-switcher-style picks) as
    // the handler for a core binding name/action pair.
    _restoreBuiltin: function (name, actionId) {
        Main.keybindingManager.setBuiltinHandler(name, actionId,
            (d, w, b) => Main.wm._startAppSwitcher(d, w, b), Cinnamon.ActionMode.NORMAL);
    },

    enable: function () {
        Main.keybindingManager.addHotKey(NEXT_KEY, NEXT_BINDING, (...args) => {
            let binding = args.find(a => a && typeof a.get_mask === "function");
            this._open(binding, false);
        });
        Main.keybindingManager.addHotKey(PREV_KEY, PREV_BINDING, (...args) => {
            let binding = args.find(a => a && typeof a.get_mask === "function");
            this._open(binding, true);
        });

        // Take over plain Alt+Tab / Shift+Alt+Tab the same way the stock
        // switcher claims them (setBuiltinHandler), so this is a straight,
        // fully reversible swap of which handler answers the same binding
        // names/actions, not a patch of any core method.
        Main.keybindingManager.setBuiltinHandler("switch-windows", Meta.KeyBindingAction.SWITCH_WINDOWS,
            (d, w, b) => this._open(b, false), Cinnamon.ActionMode.NORMAL);
        Main.keybindingManager.setBuiltinHandler("switch-windows-backward", Meta.KeyBindingAction.SWITCH_WINDOWS_BACKWARD,
            (d, w, b) => this._open(b, true), Cinnamon.ActionMode.NORMAL);
    },

    disable: function () {
        Main.keybindingManager.removeHotKey(NEXT_KEY);
        Main.keybindingManager.removeHotKey(PREV_KEY);

        this._restoreBuiltin("switch-windows", Meta.KeyBindingAction.SWITCH_WINDOWS);
        this._restoreBuiltin("switch-windows-backward", Meta.KeyBindingAction.SWITCH_WINDOWS_BACKWARD);

        if (this._switcher && !this._switcher._destroyed) {
            this._switcher.destroy();
        }
        this._switcher = null;
    },
};

let cubeFlipper = null;

function init(metadata) {
    cubeFlipper = new CubeFlipperExtension();
}

function enable() {
    cubeFlipper.enable();
}

function disable() {
    cubeFlipper.disable();
}
