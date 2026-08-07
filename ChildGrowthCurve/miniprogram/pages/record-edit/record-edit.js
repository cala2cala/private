const app = getApp();

Page({
  data: {
    statusBarHeight: 20,
    child: null,
    isEdit: false,
    form: {
      date: '',
      height: '',
      weight: '',
      head: '',
      note: ''
    },
    errors: []
  },

  onLoad(options) {
    const sys = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 });
    const child = app && app.$child ? app.$child.getCurrent() : null;
    if (!child) {
      wx.showToast({ title: '请先创建孩子档案', icon: 'none' });
      return;
    }
    var today = new Date();
    var y = today.getFullYear();
    var m = today.getMonth() + 1;
    var d = today.getDate();
    var todayStr = y + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d;
    var form = { date: todayStr, height: '', weight: '', head: '', note: '' };
    var isEdit = false;
    if (options && options.id) {
      var r = app && app.$record ? app.$record.get(options.id) : null;
      if (r) {
        isEdit = true;
        form = {
          date: r.date,
          height: r.height != null ? String(r.height) : '',
          weight: r.weight != null ? String(r.weight) : '',
          head: r.head != null ? String(r.head) : '',
          note: r.note || ''
        };
      }
    }
    this.setData({ child: child, isEdit: isEdit, form: form });
  },

  onFieldInput(e) {
    var field = e.currentTarget.dataset.field;
    var form = Object.assign({}, this.data.form);
    form[field] = e.detail.value;
    this.setData({ form: form });
  },

  onDateChange(e) {
    var form = Object.assign({}, this.data.form, { date: e.detail.value });
    this.setData({ form: form });
  },

  onBack() {
    wx.navigateBack();
  },

  onSave() {
    var self = this;
    if (!app || !app.$record || !this.data.child) {
      wx.showToast({ title: '服务未就绪', icon: 'none' });
      return;
    }
    var f = this.data.form;
    var input = {
      date: f.date,
      height: f.height,
      weight: f.weight,
      head: f.head,
      note: f.note,
      source: 'manual'
    };
    var res;
    if (this.data.isEdit) {
      var list = app.$record.list(this.data.child.id);
      var target = (list || []).find(function (x) { return x.date === f.date; });
      if (!target) {
        res = app.$record.add(self.data.child.id, input);
      } else {
        res = app.$record.update(target.id, input);
      }
    } else {
      res = app.$record.add(self.data.child.id, input);
    }
    if (!res || !res.ok) {
      this.setData({ errors: (res && res.errors) || ['保存失败'] });
      wx.showToast({ title: (res && res.errors && res.errors[0]) || '保存失败', icon: 'none' });
      return;
    }
    wx.showToast({ title: '已保存', icon: 'success' });
    setTimeout(function () { wx.navigateBack(); }, 600);
  },

  onDelete() {
    wx.showToast({ title: '敬请期待', icon: 'none' });
  }
});
