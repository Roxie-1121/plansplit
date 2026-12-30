const U = require('../../utils/ui');
const B = require('../../utils/badges');

Component({
  data: { visible: false, on: false, name: '', desc: '', src: '', topPad: 0 },
  lifetimes: {
    attached() { this.setData({ topPad: U.navTop() }); },
    detached() { this._clear(); }
  },
  methods: {
    _clear() {
      if (this._t1) clearTimeout(this._t1);
      if (this._t2) clearTimeout(this._t2);
      if (this._t3) clearTimeout(this._t3);
      this._t1 = this._t2 = this._t3 = null;
    },
    show(item) {
      if (!item) return;
      this._clear();
      this.setData({ visible: true, on: false, name: item.name || '', desc: item.desc || '', src: B.badgeSrc(item.name, true) });
      this._t1 = setTimeout(() => this.setData({ on: true }), 30);
      this._t2 = setTimeout(() => {
        this.setData({ on: false });
        this._t3 = setTimeout(() => this.setData({ visible: false }), 360);
      }, 3000);
    },
    onTap() {
      this._clear();
      this.setData({ on: false });
      this._t3 = setTimeout(() => this.setData({ visible: false }), 360);
    }
  }
});
