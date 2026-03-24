class InputManager {
    constructor(canvas) {
        this.canvas = canvas;
        this.keys = {};
        this.mouseX = 0;
        this.mouseY = 0;
        this.mouseDown = false;
        this.rightClick = false;
        this._rightClickConsumed = false;

        this._onKeyDown = (e) => {
            this.keys[e.code] = true;
            if (e.code === 'Escape') {
                e.preventDefault();
                if (this.onEscape) this.onEscape();
            }
        };
        this._onKeyUp = (e) => { this.keys[e.code] = false; };
        this._onMouseMove = (e) => { this.mouseX = e.clientX; this.mouseY = e.clientY; };
        this._onMouseDown = (e) => {
            if (e.button === 0) this.mouseDown = true;
            if (e.button === 2) { this.rightClick = true; this._rightClickConsumed = false; }
        };
        this._onMouseUp = (e) => { if (e.button === 0) this.mouseDown = false; };
        this._onContextMenu = (e) => { e.preventDefault(); };

        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('mousemove', this._onMouseMove);
        window.addEventListener('mousedown', this._onMouseDown);
        window.addEventListener('mouseup', this._onMouseUp);
        window.addEventListener('contextmenu', this._onContextMenu);

        this.onEscape = null;
    }

    consumeRightClick() {
        if (this.rightClick && !this._rightClickConsumed) {
            this._rightClickConsumed = true;
            this.rightClick = false;
            return true;
        }
        return false;
    }

    isDown(code) { return !!this.keys[code]; }

    destroy() {
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('mousemove', this._onMouseMove);
        window.removeEventListener('mousedown', this._onMouseDown);
        window.removeEventListener('mouseup', this._onMouseUp);
        window.removeEventListener('contextmenu', this._onContextMenu);
    }
}
