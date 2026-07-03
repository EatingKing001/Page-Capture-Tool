'use strict'

window.PageCapturePlugin = window.PageCapturePlugin || {}

;(function registerApiModule(namespace) {
  async function requestJson(url, options = {}, apiKey = '') {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    }

    if (apiKey) {
      headers['X-Page-Capture-Key'] = apiKey
    }

    const response = await fetch(url, {
      ...options,
      headers,
    })

    const isJson = response.headers
      .get('content-type')
      ?.toLowerCase()
      .includes('application/json')
    const payload = isJson ? await response.json() : null

    if (!response.ok) {
      const message =
        payload?.message || payload?.error || '本地抓取服务返回了异常响应。'
      throw new Error(message)
    }

    return payload
  }

  namespace.api = {
    health(baseUrl, apiKey) {
      return requestJson(`${baseUrl}/api/health`, {
        method: 'GET',
      }, apiKey)
    },

    validateUrl(baseUrl, url, apiKey) {
      return requestJson(`${baseUrl}/api/validate`, {
        method: 'POST',
        body: JSON.stringify({ url }),
      }, apiKey)
    },

    startCapture(baseUrl, url, apiKey) {
      return requestJson(`${baseUrl}/api/capture`, {
        method: 'POST',
        body: JSON.stringify({ url }),
      }, apiKey)
    },

    getJob(baseUrl, jobId, apiKey) {
      return requestJson(`${baseUrl}/api/jobs/${encodeURIComponent(jobId)}`, {
        method: 'GET',
      }, apiKey)
    },

    stopJob(baseUrl, jobId, apiKey) {
      return requestJson(
        `${baseUrl}/api/jobs/${encodeURIComponent(jobId)}/stop`,
        {
          method: 'POST',
        },
        apiKey,
      )
    },

    async fetchSegmentBytes(url) {
      const response = await fetch(url)

      if (!response.ok) {
        throw new Error('读取截图文件失败，请稍后重试。')
      }

      return response.arrayBuffer()
    },
  }
})(window.PageCapturePlugin)
