Component({
  data: {
    selected: 0,
    list: [
      {
        pagePath: '/pages/index/index',
        text: '首页',
        icon: '/assets/tab/home-inactive.svg',
        activeIcon: '/assets/tab/home-active.svg'
      },
      {
        pagePath: '/pages/records/records',
        text: '记录',
        icon: '/assets/tab/records-inactive.svg',
        activeIcon: '/assets/tab/records-active.svg'
      },
      {
        pagePath: '/pages/profile/profile',
        text: '我的',
        icon: '/assets/tab/profile-inactive.svg',
        activeIcon: '/assets/tab/profile-active.svg'
      }
    ]
  },
  methods: {
    switchTab(e) {
      const { path, index } = e.currentTarget.dataset
      wx.switchTab({ url: path })
      this.setData({ selected: index })
    }
  }
})
