Component({
  properties: {
    current: { type: String, value: '' }
  },
  methods: {
    go(e) {
      const key = e.currentTarget.dataset.key;
      const map = {
        checkin: '/pages/checkin/checkin',
        progress: '/pages/progress/progress',
        chat: '/pages/chat/chat',
        ledger: '/pages/ledger/ledger',
        wizard: '/pages/wizard/wizard'
      };
      if (!map[key]) return;
      const ps = getCurrentPages();
      const cur = ps.length ? ps[ps.length - 1].route : '';
      if (cur === map[key].slice(1)) return;
      wx.reLaunch({ url: map[key] });
    }
  }
});
