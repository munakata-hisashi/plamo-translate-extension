// Background script for PLaMo Translate extension

const SERVER_URL = 'http://localhost:8080';
const HEALTH_CHECK_TTL_MS = 5000;

let lastHealthCheck = {
  checkedAt: 0,
  ok: false
};

// Create context menu on installation
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'translateToJapanese',
    title: 'Translate to Japanese (PLaMo)',
    contexts: ['selection']
  });

  chrome.contextMenus.create({
    id: 'translateToEnglish',
    title: 'Translate to English (PLaMo)',
    contexts: ['selection']
  });

  chrome.contextMenus.create({
    id: 'translatePageToJapanese',
    title: 'Translate Page to Japanese (PLaMo)',
    contexts: ['page']
  });

  chrome.contextMenus.create({
    id: 'translatePageToEnglish',
    title: 'Translate Page to English (PLaMo)',
    contexts: ['page']
  });
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'translateToJapanese') {
    translateText(info.selectionText, 'English', 'Japanese', tab.id);
  } else if (info.menuItemId === 'translateToEnglish') {
    translateText(info.selectionText, 'Japanese', 'English', tab.id);
  } else if (info.menuItemId === 'translatePageToJapanese') {
    chrome.tabs.sendMessage(tab.id, {
      type: 'translatePage',
      from: 'English',
      to: 'Japanese'
    }, () => {
      if (chrome.runtime.lastError) {
        console.error('[Background] Error sending translatePage message:', chrome.runtime.lastError);
      }
    });
  } else if (info.menuItemId === 'translatePageToEnglish') {
    chrome.tabs.sendMessage(tab.id, {
      type: 'translatePage',
      from: 'Japanese',
      to: 'English'
    }, () => {
      if (chrome.runtime.lastError) {
        console.error('[Background] Error sending translatePage message:', chrome.runtime.lastError);
      }
    });
  }
});

async function translateText(text, fromLang, toLang, tabId) {
  console.log(`[Background] Starting translation: "${text}" from ${fromLang} to ${toLang}`);

  try {
    const isServerAvailable = await checkServerHealth();

    if (!isServerAvailable) {
      throw new Error('Translation server is not running. Please start the server with: uv run translate_server.py');
    }

    // Show loading indicator
    console.log('[Background] Sending loading message...');
    chrome.tabs.sendMessage(tabId, {
      type: 'showLoading',
      text: text
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('[Background] Error sending loading message:', chrome.runtime.lastError);
      } else {
        console.log('[Background] Loading message sent successfully');
      }
    });

    // Call translation API
    console.log('[Background] Calling translation API...');
    const result = await callTranslationApi(text, fromLang, toLang);
    console.log('[Background] Translation result:', result.translated);

    // Send result to content script
    console.log('[Background] Sending translation result...');
    chrome.tabs.sendMessage(tabId, {
      type: 'showTranslation',
      original: text,
      translated: result.translated,
      from: result.from,
      to: result.to
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('[Background] Error sending translation result:', chrome.runtime.lastError);
      } else {
        console.log('[Background] Translation result sent successfully');
      }
    });

  } catch (error) {
    console.error('[Background] Translation error:', error);
    chrome.tabs.sendMessage(tabId, {
      type: 'showError',
      message: error.message || 'Translation failed'
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('[Background] Error sending error message:', chrome.runtime.lastError);
      }
    });
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'translateText') {
    handleTranslateRequest(message, sendResponse);
    return true;
  }

  if (message.type === 'checkServer') {
    checkServerHealth().then((ok) => {
      sendResponse({ ok });
    });
    return true;
  }

  return false;
});

async function handleTranslateRequest(message, sendResponse) {
  const text = message.text;
  const fromLang = message.from || 'English';
  const toLang = message.to || 'Japanese';

  if (!text) {
    sendResponse({ ok: false, error: 'No text provided' });
    return;
  }

  try {
    const isServerAvailable = await checkServerHealth();
    if (!isServerAvailable) {
      throw new Error('Translation server is not running. Please start the server with: uv run translate_server.py');
    }

    const result = await callTranslationApi(text, fromLang, toLang);
    sendResponse({ ok: true, translated: result.translated, from: result.from, to: result.to });
  } catch (error) {
    sendResponse({ ok: false, error: error.message || 'Translation failed' });
  }
}

async function callTranslationApi(text, fromLang, toLang) {
  const response = await fetch(`${SERVER_URL}/translate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      text: text,
      from: fromLang,
      to: toLang
    })
  });

  if (!response.ok) {
    let errorMessage = 'Translation failed';
    try {
      const error = await response.json();
      errorMessage = error.error || errorMessage;
    } catch (parseError) {
      // Ignore JSON parse errors and use generic message.
    }
    throw new Error(errorMessage);
  }

  return await response.json();
}

async function checkServerHealth() {
  const now = Date.now();
  if (now - lastHealthCheck.checkedAt < HEALTH_CHECK_TTL_MS) {
    return lastHealthCheck.ok;
  }

  const healthCheck = await fetch(`${SERVER_URL}/health`).catch(() => null);
  const ok = !!healthCheck && healthCheck.ok;
  lastHealthCheck = { checkedAt: now, ok };
  return ok;
}
