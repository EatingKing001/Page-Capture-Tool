'use strict'

window.PageCapturePlugin = window.PageCapturePlugin || {}

;(function registerStateModule(namespace) {
  namespace.createState = function createState() {
    const config = Object.assign(
      { serviceBaseUrl: 'http://localhost:3845', apiKey: '' },
      window.PageCaptureConfig || window.PAGE_CAPTURE_CONFIG || {},
    )

    return {
      serviceBaseUrl: config.serviceBaseUrl.replace(/\/$/, ''),
      apiKey: config.apiKey,
      url: '',
      validation: {
        status: 'idle',
        message: '请输入待抓取的目标页面链接。',
        normalizedUrl: '',
      },
      capture: {
        status: 'idle',
        jobId: '',
        message: '',
        progress: {
          current: 0,
          total: 0,
        },
      },
      results: [],
      selectedIds: new Set(),
      validationTimerId: null,
      pollingTimerId: null,
      isImporting: false,
    }
  }
})(window.PageCapturePlugin)
