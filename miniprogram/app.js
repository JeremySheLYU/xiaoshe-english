App({
  onLaunch() {
    // Set this public environment identifier after linking a CloudBase environment.
    const env = ''
    this.hasCloud = Boolean(env && wx.cloud)
    if (this.hasCloud) wx.cloud.init({ env, traceUser: false })
  }
})
