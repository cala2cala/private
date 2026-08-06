Component({
  data: {
    selected: 0,
    list: [
      {
        pagePath: '/pages/index/index',
        text: 'Home',
        icon: '/assets/tab/home-inactive.svg',
        activeIcon: '/assets/tab/home-active.svg'
      },
      {
        pagePath: '/pages/records/records',
        text: 'Records',
        icon: '/assets/tab/records.svg',
        activeIcon: '/assets/tab/records-active.svg'
      },
      {
        pagePath: '/pages/profile/profile',
        text: 'Profile',
        icon: '/assets/tab/profile.svg',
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
