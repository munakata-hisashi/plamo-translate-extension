// Content script for displaying translation results

console.log('[Content] PLaMo Translate content script loaded');

let translationPopup = null;
let pageTranslationOverlay = null;
let pageTranslationStatus = null;
let pageTranslationProgress = null;
let pageTranslationCancelButton = null;
let isPageTranslationRunning = false;
let cancelPageTranslation = false;

// Listen for messages from background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[Content] Received message:', message);

  if (message.type === 'showLoading') {
    console.log('[Content] Showing loading popup');
    showTranslationPopup('Translating...', message.text, true);
  } else if (message.type === 'showTranslation') {
    console.log('[Content] Showing translation popup');
    showTranslationPopup(message.translated, message.original, false);
  } else if (message.type === 'showError') {
    console.log('[Content] Showing error popup');
    showTranslationPopup(`Error: ${message.message}`, '', false, true);
  } else if (message.type === 'translatePage') {
    console.log('[Content] Starting page translation');
    translatePage(message.from, message.to);
  }

  // Send response to confirm message received
  sendResponse({received: true});
});

function showTranslationPopup(translated, original, isLoading, isError = false) {
  console.log('[Content] showTranslationPopup called:', { translated, original, isLoading, isError });

  // Remove existing popup
  if (translationPopup) {
    console.log('[Content] Removing existing popup');
    translationPopup.remove();
  }

  // Create popup element
  translationPopup = document.createElement('div');
  translationPopup.id = 'plamo-translate-popup';
  translationPopup.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    max-width: 400px;
    background: white;
    border: 2px solid ${isError ? '#ff4444' : '#4CAF50'};
    border-radius: 8px;
    padding: 16px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 999999;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    font-size: 14px;
    line-height: 1.5;
  `;

  // Create close button
  const closeButton = document.createElement('button');
  closeButton.textContent = '×';
  closeButton.style.cssText = `
    position: absolute;
    top: 8px;
    right: 8px;
    border: none;
    background: none;
    font-size: 24px;
    cursor: pointer;
    color: #666;
    padding: 0;
    width: 24px;
    height: 24px;
    line-height: 1;
  `;
  closeButton.onclick = () => translationPopup.remove();

  // Create content
  const content = document.createElement('div');
  content.style.paddingRight = '24px';

  if (isLoading) {
    content.innerHTML = `
      <div style="color: #666; margin-bottom: 8px;">⏳ ${translated}</div>
      <div style="color: #999; font-size: 12px;">${original.substring(0, 100)}${original.length > 100 ? '...' : ''}</div>
    `;
  } else if (isError) {
    content.innerHTML = `<div style="color: #ff4444;">${translated}</div>`;
  } else {
    content.innerHTML = `
      <div style="color: #333; font-weight: 500; margin-bottom: 8px;">${translated}</div>
      <div style="color: #999; font-size: 12px; border-top: 1px solid #eee; padding-top: 8px; margin-top: 8px;">
        Original: ${original.substring(0, 100)}${original.length > 100 ? '...' : ''}
      </div>
    `;
  }

  translationPopup.appendChild(closeButton);
  translationPopup.appendChild(content);

  console.log('[Content] Appending popup to document.body');
  document.body.appendChild(translationPopup);
  console.log('[Content] Popup appended successfully');

  // Auto-close after 10 seconds (except for loading)
  if (!isLoading) {
    setTimeout(() => {
      if (translationPopup) {
        translationPopup.remove();
      }
    }, 10000);
  }
}

async function translatePage(fromLang, toLang) {
  if (isPageTranslationRunning) {
    if (pageTranslationStatus) {
      pageTranslationStatus.textContent = 'Page translation is already running.';
    }
    return;
  }

  isPageTranslationRunning = true;
  cancelPageTranslation = false;

  showPageTranslationOverlay(fromLang, toLang);

  const serverOk = await checkServerAvailability();
  if (!serverOk) {
    finalizePageTranslation('Translation server is not running.');
    isPageTranslationRunning = false;
    return;
  }

  const textNodes = collectTranslatableTextNodes(document.body);
  if (textNodes.length === 0) {
    finalizePageTranslation('No translatable text found.');
    isPageTranslationRunning = false;
    return;
  }

  updatePageTranslationOverlay(0, textNodes.length, 0);

  let completed = 0;
  let errors = 0;

  for (const node of textNodes) {
    if (cancelPageTranslation) {
      break;
    }

    const originalText = node.nodeValue;
    if (!originalText || !originalText.trim()) {
      completed += 1;
      updatePageTranslationOverlay(completed, textNodes.length, errors);
      continue;
    }

    const response = await requestTranslation(originalText, fromLang, toLang);
    if (response.ok && response.translated) {
      node.nodeValue = response.translated;
    } else {
      errors += 1;
      console.warn('[Content] Page translation error:', response.error || 'Unknown error');
    }

    completed += 1;
    updatePageTranslationOverlay(completed, textNodes.length, errors);
  }

  isPageTranslationRunning = false;

  if (cancelPageTranslation) {
    finalizePageTranslation(`Page translation stopped at ${completed} / ${textNodes.length}.`);
    return;
  }

  if (errors > 0) {
    finalizePageTranslation(`Page translated with ${errors} errors.`);
    return;
  }

  finalizePageTranslation('Page translation complete.');
}

function collectTranslatableTextNodes(root) {
  const nodes = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      if (!node.nodeValue || !node.nodeValue.trim()) {
        return NodeFilter.FILTER_REJECT;
      }

      const parent = node.parentElement;
      if (!parent) {
        return NodeFilter.FILTER_REJECT;
      }

      if (parent.isContentEditable) {
        return NodeFilter.FILTER_REJECT;
      }

      if (parent.closest('script, style, noscript, textarea, input, code, pre, samp, kbd')) {
        return NodeFilter.FILTER_REJECT;
      }

      if (parent.closest('#plamo-translate-popup, #plamo-translate-page-overlay')) {
        return NodeFilter.FILTER_REJECT;
      }

      return NodeFilter.FILTER_ACCEPT;
    }
  });

  let currentNode = walker.nextNode();
  while (currentNode) {
    nodes.push(currentNode);
    currentNode = walker.nextNode();
  }

  return nodes;
}

function showPageTranslationOverlay(fromLang, toLang) {
  if (pageTranslationOverlay) {
    pageTranslationOverlay.remove();
  }

  pageTranslationOverlay = document.createElement('div');
  pageTranslationOverlay.id = 'plamo-translate-page-overlay';
  pageTranslationOverlay.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    max-width: 320px;
    background: white;
    border: 2px solid #4CAF50;
    border-radius: 8px;
    padding: 12px 16px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 999999;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    font-size: 13px;
    line-height: 1.4;
  `;

  const title = document.createElement('div');
  title.style.cssText = 'font-weight: 600; margin-bottom: 6px; color: #333;';
  title.textContent = `Translating page (${fromLang} -> ${toLang})`;

  pageTranslationStatus = document.createElement('div');
  pageTranslationStatus.style.cssText = 'color: #666; margin-bottom: 6px;';
  pageTranslationStatus.textContent = 'Preparing...';

  pageTranslationProgress = document.createElement('div');
  pageTranslationProgress.style.cssText = 'color: #999; margin-bottom: 8px;';
  pageTranslationProgress.textContent = '0 / 0';

  pageTranslationCancelButton = document.createElement('button');
  pageTranslationCancelButton.textContent = 'Stop';
  pageTranslationCancelButton.style.cssText = `
    border: 1px solid #ccc;
    background: #f7f7f7;
    border-radius: 6px;
    padding: 4px 10px;
    cursor: pointer;
    font-size: 12px;
  `;
  pageTranslationCancelButton.onclick = () => {
    cancelPageTranslation = true;
    pageTranslationCancelButton.disabled = true;
    pageTranslationCancelButton.textContent = 'Stopping...';
  };

  pageTranslationOverlay.appendChild(title);
  pageTranslationOverlay.appendChild(pageTranslationStatus);
  pageTranslationOverlay.appendChild(pageTranslationProgress);
  pageTranslationOverlay.appendChild(pageTranslationCancelButton);

  document.body.appendChild(pageTranslationOverlay);
}

function updatePageTranslationOverlay(completed, total, errors) {
  if (!pageTranslationOverlay) {
    return;
  }

  if (pageTranslationStatus) {
    pageTranslationStatus.textContent = errors > 0 ? `Translating... (${errors} errors)` : 'Translating...';
  }

  if (pageTranslationProgress) {
    pageTranslationProgress.textContent = `${completed} / ${total}`;
  }
}

function finalizePageTranslation(message) {
  if (!pageTranslationOverlay) {
    return;
  }

  if (pageTranslationStatus) {
    pageTranslationStatus.textContent = message;
  }

  if (pageTranslationProgress) {
    pageTranslationProgress.textContent = '';
  }

  if (pageTranslationCancelButton) {
    pageTranslationCancelButton.disabled = true;
    pageTranslationCancelButton.style.display = 'none';
  }

  setTimeout(() => {
    if (pageTranslationOverlay) {
      pageTranslationOverlay.remove();
      pageTranslationOverlay = null;
      pageTranslationStatus = null;
      pageTranslationProgress = null;
      pageTranslationCancelButton = null;
    }
  }, 4000);
}

function requestTranslation(text, fromLang, toLang) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({
      type: 'translateText',
      text: text,
      from: fromLang,
      to: toLang
    }, (response) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }

      if (!response) {
        resolve({ ok: false, error: 'No response from background' });
        return;
      }

      resolve(response);
    });
  });
}

function checkServerAvailability() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'checkServer' }, (response) => {
      if (chrome.runtime.lastError) {
        resolve(false);
        return;
      }

      resolve(!!(response && response.ok));
    });
  });
}
