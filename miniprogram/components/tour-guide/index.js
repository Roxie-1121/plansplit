Component({
  data: {
    visible: false, title: '', text: '', hint: '',
    ring: { left: 0, top: 0, width: 0, height: 0 }, bubbleTop: false
  },
  methods: {
    show(info) {
      this.setData({
        visible: true,
        title: info.title || '', text: info.text || '', hint: info.hint || '',
        ring: info.ring || { left: 0, top: 0, width: 0, height: 0 },
        bubbleTop: !!info.bubbleTop
      });
    },
    hide() { this.setData({ visible: false }); },
    noop() {},
    onTap() { this.triggerEvent('advance'); },
    onSkip() { this.triggerEvent('skip'); }
  }
});
