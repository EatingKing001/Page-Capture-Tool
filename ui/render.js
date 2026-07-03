'use strict'

window.PageCapturePlugin = window.PageCapturePlugin || {}

;(function registerRenderModule(namespace) {
  const CAPTURE_KIND_META = {
    landing: { label: '落地页', tone: 'default' },
    navigation: { label: '跳转页', tone: 'default' },
    popup: { label: '新窗口', tone: 'default' },
    'state-change': { label: '同页状态', tone: 'default' },
    'no-change': { label: '无明显变化', tone: 'warning' },
    error: { label: '捕捉失败', tone: 'error' },
  }

  namespace.renderApp = function renderApp({ state, elements, handlers }) {
    renderStatus(state, elements)
    renderButtons(state, elements)
    renderProgress(state, elements)
    renderResults(state, elements, handlers)
  }

  function renderStatus(state, elements) {
    elements.statusRow.textContent = state.validation.message
    elements.statusRow.dataset.tone = resolveStatusTone(state.validation.status)
  }

  function renderButtons(state, elements) {
    const hasSelectableResult = state.results.some(
      (item) => item.hasVisual && state.selectedIds.has(item.id),
    )
    const isCapturing = state.capture.status === 'running'
    const isStopping = state.capture.status === 'stopping'

    elements.fetchButton.hidden = state.validation.status !== 'valid' || isCapturing
    elements.fetchButton.disabled =
      state.validation.status !== 'valid' || isCapturing || isStopping
    elements.stopButton.disabled = !(isCapturing || isStopping)
    elements.importButton.disabled =
      state.isImporting || isCapturing || !hasSelectableResult
    elements.importButton.textContent = state.isImporting ? '导入中...' : '导入'
  }

  function renderProgress(state, elements) {
    const isVisible =
      state.capture.status === 'running' || state.capture.status === 'stopping'
    const current = state.capture.progress.current || 0
    const total = state.capture.progress.total || 0
    const ratio = total === 0 ? 0 : Math.min(100, Math.round((current / total) * 100))

    elements.progressShell.classList.toggle('is-visible', isVisible)
    elements.progressCopy.textContent =
      state.capture.message ||
      (isVisible ? '正在处理中，请稍候…' : '抓取完成后会在这里显示进度。')
    elements.progressValue.style.width = `${ratio}%`

    if (state.capture.status === 'completed') {
      elements.resultsMeta.textContent = `已完成，共得到 ${state.results.length} 条结果`
      return
    }

    if (state.capture.status === 'failed') {
      elements.resultsMeta.textContent = '任务失败'
      return
    }

    if (state.capture.status === 'stopped') {
      elements.resultsMeta.textContent = '任务已停止'
      return
    }

    if (isVisible) {
      elements.resultsMeta.textContent =
        total > 0 ? `进行中 ${current}/${total}` : '正在初始化任务'
      return
    }

    elements.resultsMeta.textContent =
      state.results.length > 0 ? `已获取 ${state.results.length} 条结果` : '尚未开始抓取'
  }

  function renderResults(state, elements, handlers) {
    elements.resultsGrid.textContent = ''

    if (state.results.length === 0) {
      const emptyNode = document.createElement('div')
      emptyNode.className = 'empty-state'
      emptyNode.textContent =
        state.capture.status === 'failed'
          ? state.capture.message || '抓取失败，请检查服务日志。'
          : state.capture.status === 'stopped'
            ? '当前任务已停止。你可以修改链接后重新发起抓取。'
            : '校验通过后点击“获取截图”，这里会陈列落地页、交互状态页和跳转页截图。'
      elements.resultsGrid.appendChild(emptyNode)
      return
    }

    for (const item of state.results) {
      elements.resultsGrid.appendChild(createResultCard(state, item, handlers))
    }
  }

  function createResultCard(state, item, handlers) {
    const meta = CAPTURE_KIND_META[item.captureKind] || CAPTURE_KIND_META.landing
    const card = document.createElement('label')
    card.className = 'result-card'
    card.classList.toggle('is-selected', state.selectedIds.has(item.id))

    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    checkbox.className = 'result-card__checkbox'
    checkbox.checked = state.selectedIds.has(item.id)
    checkbox.disabled = !item.hasVisual
    checkbox.addEventListener('change', () => handlers.toggleSelection(item.id))

    const body = document.createElement('div')
    body.className = 'result-card__body'

    const head = document.createElement('div')
    head.className = 'result-card__head'

    const title = document.createElement('h3')
    title.className = 'result-card__title'
    title.textContent = item.name

    const pill = document.createElement('span')
    pill.className = 'pill'
    pill.dataset.tone = meta.tone
    pill.textContent = meta.label

    head.append(title, pill)
    body.appendChild(head)

    if (item.previewUrl) {
      const preview = document.createElement('img')
      preview.className = 'result-card__preview'
      preview.loading = 'lazy'
      preview.alt = item.name
      preview.src = item.previewUrl
      body.appendChild(preview)
    } else {
      const placeholder = document.createElement('div')
      placeholder.className = 'result-card__placeholder'
      placeholder.textContent = '当前交互没有可导入截图，可查看摘要了解原因。'
      body.appendChild(placeholder)
    }

    const summary = document.createElement('p')
    summary.className = 'result-card__summary'
    summary.textContent = item.summary

    const url = document.createElement('p')
    url.className = 'result-card__url'
    url.textContent = item.finalUrl || item.sourceUrl

    body.append(summary, url)
    card.append(checkbox, body)

    return card
  }

  function resolveStatusTone(status) {
    if (status === 'valid') return 'success'
    if (status === 'invalid' || status === 'failed') return 'error'
    if (status === 'checking') return 'warning'
    return 'default'
  }
})(window.PageCapturePlugin)
