'use strict'

;(function bootstrapPluginUi(namespace) {
  const state = namespace.createState()
  const api = namespace.api

  const elements = {
    urlInput: document.getElementById('url-input'),
    statusRow: document.getElementById('status-row'),
    fetchButton: document.getElementById('fetch-button'),
    stopButton: document.getElementById('stop-button'),
    importButton: document.getElementById('import-button'),
    cancelButton: document.getElementById('cancel-button'),
    resultsGrid: document.getElementById('results-grid'),
    resultsMeta: document.getElementById('results-meta'),
    progressShell: document.getElementById('progress-shell'),
    progressCopy: document.getElementById('progress-copy'),
    progressValue: document.getElementById('progress-value'),
  }

  const handlers = { toggleSelection }

  bindEvents()
  render()
  pingService()
  notifyInitialSize()

  function bindEvents() {
    elements.urlInput.addEventListener('input', handleUrlInput)
    elements.fetchButton.addEventListener('click', handleStartCapture)
    elements.stopButton.addEventListener('click', handleStopCapture)
    elements.importButton.addEventListener('click', handleImport)
    elements.cancelButton.addEventListener('click', handleCancel)
  }

  function render() {
    namespace.renderApp({ state, elements, handlers })
  }

  async function pingService() {
    try {
      await api.health(state.serviceBaseUrl, state.apiKey)

      if (state.validation.status === 'idle') {
        state.validation.message = '本地抓取服务已就绪，请输入目标网页链接。'
      }
    } catch (error) {
      state.validation.status = 'failed'
      state.validation.message = formatError(
        error,
        '无法连接本地抓取服务，请先执行 npm run service。',
      )
    }

    render()
  }

  function handleUrlInput(event) {
    state.url = event.target.value.trim()

    if (state.validationTimerId) {
      window.clearTimeout(state.validationTimerId)
      state.validationTimerId = null
    }

    resetCaptureState()

    if (!state.url) {
      state.validation.status = 'idle'
      state.validation.normalizedUrl = ''
      state.validation.message = '请输入待抓取的目标页面链接。'
      render()
      return
    }

    state.validation.status = 'checking'
    state.validation.message = '正在校验链接可用性…'
    render()

    state.validationTimerId = window.setTimeout(() => {
      validateCurrentUrl().catch(() => {})
    }, 450)
  }

  async function validateCurrentUrl() {
    try {
      const result = await api.validateUrl(
        state.serviceBaseUrl,
        state.url,
        state.apiKey,
      )
      state.validation.status = result.ok ? 'valid' : 'invalid'
      state.validation.normalizedUrl = result.normalizedUrl || ''
      state.validation.message = result.message
    } catch (error) {
      state.validation.status = 'failed'
      state.validation.normalizedUrl = ''
      state.validation.message = formatError(
        error,
        '链接校验失败，请确认本地抓取服务可用。',
      )
    }

    render()
  }

  async function handleStartCapture() {
    if (state.validation.status !== 'valid') {
      return
    }

    try {
      const response = await api.startCapture(
        state.serviceBaseUrl,
        state.validation.normalizedUrl || state.url,
        state.apiKey,
      )

      state.capture = {
        status: response.status,
        jobId: response.id,
        message: response.message,
        progress: response.progress || { current: 0, total: 0 },
      }
      state.results = []
      state.selectedIds.clear()
      startPolling(response.id)
    } catch (error) {
      state.capture.status = 'failed'
      state.capture.message = formatError(error, '启动抓取任务失败。')
    }

    render()
  }

  function startPolling(jobId) {
    stopPolling()

    const poll = async () => {
      try {
        const snapshot = await api.getJob(
          state.serviceBaseUrl,
          jobId,
          state.apiKey,
        )
        state.capture.status = snapshot.status
        state.capture.message = snapshot.message
        state.capture.progress = snapshot.progress || { current: 0, total: 0 }
        state.results = Array.isArray(snapshot.items) ? snapshot.items : []
        pruneSelection()
        render()

        if (isFinishedStatus(snapshot.status)) {
          stopPolling()
        }
      } catch (error) {
        state.capture.status = 'failed'
        state.capture.message = formatError(error, '读取任务进度失败。')
        stopPolling()
        render()
      }
    }

    poll().catch(() => {})
    state.pollingTimerId = window.setInterval(() => {
      poll().catch(() => {})
    }, 1200)
  }

  async function handleStopCapture() {
    if (!state.capture.jobId) {
      return
    }

    state.capture.status = 'stopping'
    state.capture.message = '正在请求停止任务…'
    render()

    try {
      const response = await api.stopJob(
        state.serviceBaseUrl,
        state.capture.jobId,
        state.apiKey,
      )
      state.capture.status = response.status
      state.capture.message = response.message
      state.capture.progress = response.progress || state.capture.progress
      state.results = Array.isArray(response.items) ? response.items : state.results
    } catch (error) {
      state.capture.status = 'failed'
      state.capture.message = formatError(error, '停止任务失败。')
    }

    render()
  }

  async function handleImport() {
    const selectedItems = state.results.filter(
      (item) => item.hasVisual && state.selectedIds.has(item.id),
    )

    if (selectedItems.length === 0) {
      return
    }

    state.isImporting = true
    render()

    try {
      const payload = []

      for (const item of selectedItems) {
        const segments = []

        for (const segment of item.segments) {
          const bytes = await api.fetchSegmentBytes(segment.url)
          segments.push({
            bytes,
            width: segment.width,
            height: segment.height,
            fileName: segment.fileName,
          })
        }

        payload.push({
          id: item.id,
          name: item.name,
          summary: item.summary,
          sourceUrl: item.sourceUrl,
          finalUrl: item.finalUrl,
          captureKind: item.captureKind,
          segments,
        })
      }

      parent.postMessage(
        {
          pluginMessage: {
            type: 'import-screenshots',
            items: payload,
          },
        },
        '*',
      )
    } catch (error) {
      state.isImporting = false
      state.capture.status = 'failed'
      state.capture.message = formatError(error, '导入前读取截图失败。')
      render()
    }
  }

  function handleCancel() {
    stopPolling()
    parent.postMessage({ pluginMessage: { type: 'cancel' } }, '*')
  }

  function toggleSelection(id) {
    if (state.selectedIds.has(id)) {
      state.selectedIds.delete(id)
    } else {
      state.selectedIds.add(id)
    }

    render()
  }

  function pruneSelection() {
    const selectableIds = new Set(
      state.results.filter((item) => item.hasVisual).map((item) => item.id),
    )

    for (const id of [...state.selectedIds]) {
      if (!selectableIds.has(id)) {
        state.selectedIds.delete(id)
      }
    }
  }

  function resetCaptureState() {
    stopPolling()
    state.results = []
    state.selectedIds.clear()
    state.capture = {
      status: 'idle',
      jobId: '',
      message: '',
      progress: { current: 0, total: 0 },
    }
  }

  function stopPolling() {
    if (state.pollingTimerId) {
      window.clearInterval(state.pollingTimerId)
      state.pollingTimerId = null
    }
  }

  function notifyInitialSize() {
    parent.postMessage(
      {
        pluginMessage: {
          type: 'resize-ui',
          width: 460,
          height: 760,
        },
      },
      '*',
    )
  }

  function isFinishedStatus(status) {
    return status === 'completed' || status === 'failed' || status === 'stopped'
  }

  function formatError(error, fallbackMessage) {
    if (error instanceof Error && error.message) {
      return error.message
    }

    return fallbackMessage
  }
})(window.PageCapturePlugin)
