const app = getApp();

Page({
  data: {
    statusBarHeight: 20,
    isEdit: false,
    editId: null,
    form: {
      name: '',
      gender: 'female',
      birthday: '',
      birthHeight: '',
      birthWeight: '',
      birthHead: '',
      note: '',
      avatar: ''
    },
    errors: []
  },

  onLoad(options) {
    const sys = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 });
    if (options && options.id) {
      var c = app && app.$child ? app.$child.get(options.id) : null;
      if (c) {
        this.setData({
          isEdit: true,
          editId: c.id,
          form: {
            name: c.name || '',
            gender: c.gender || 'female',
            birthday: c.birthday || '',
            birthHeight: c.birthHeight != null ? String(c.birthHeight) : '',
            birthWeight: c.birthWeight != null ? String(c.birthWeight) : '',
            birthHead: c.birthHead != null ? String(c.birthHead) : '',
            note: c.note || '',
            avatar: c.avatar || ''
          }
        });
      }
    }
  },

  onFieldInput(e) {
    var field = e.currentTarget.dataset.field;
    var form = Object.assign({}, this.data.form);
    form[field] = e.detail.value;
    this.setData({ form: form });
  },

  onSelectGender(e) {
    var g = e.currentTarget.dataset.gender;
    var form = Object.assign({}, this.data.form, { gender: g });
    this.setData({ form: form });
  },

  onBirthdayChange(e) {
    var form = Object.assign({}, this.data.form, { birthday: e.detail.value });
    this.setData({ form: form });
  },

  onBack() {
    wx.navigateBack();
  },

  onSave() {
    if (!app || !app.$child) {
      wx.showToast({ title: '服务未就绪', icon: 'none' });
      return;
    }
    var f = this.data.form;
    var payload = {
      name: f.name,
      gender: f.gender,
      birthday: f.birthday,
      birthHeight: f.birthHeight,
      birthWeight: f.birthWeight,
      birthHead: f.birthHead,
      note: f.note,
      avatar: f.avatar
    };
    var res;
    if (this.data.isEdit) {
      res = app.$child.update(this.data.editId, payload);
    } else {
      res = app.$child.create(payload);
    }
    if (!res || !res.ok) {
      this.setData({ errors: (res && res.errors) || ['保存失败'] });
      wx.showToast({ title: (res && res.errors && res.errors[0]) || '保存失败', icon: 'none' });
      return;
    }
    if (!this.data.isEdit && res.data && res.data.id) {
      app.$child.setCurrent(res.data.id);
    }
    wx.showToast({ title: '已保存', icon: 'success', duration: 1000 });
    wx.navigateBack();
  }
});
