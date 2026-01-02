// Background script for PLaMo Translate extension

const SERVER_URL = 'http://localhost:8080';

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
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'translateToJapanese') {
    translateText(info.selectionText, 'English', 'Japanese', tab.id);
  } else if (info.menuItemId === 'translateToEnglish') {
    translateText(info.selectionText, 'Japanese', 'English', tab.id);
  }
});

async function translateText(text, fromLang, toLang, tabId) {
  console.log(`[Background] Starting translation: "${text}" from ${fromLang} to ${toLang}`);

  try {
    // Check if server is running
    const healthCheck = await fetch(`${SERVER_URL}/health`).catch(() => null);

    if (!healthCheck || !healthCheck.ok) {
      console.error('[Background] Server is not running');
      chrome.tabs.sendMessage(tabId, {
        type: 'showError',
        message: 'Translation server is not running. Please start the server with: uv run translate_server.py'
      }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('[Background] Error sending message:', chrome.runtime.lastError);
        }
      });
      return;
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
      const error = await response.json();
      throw new Error(error.error || 'Translation failed');
    }

    const result = await response.json();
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
      message: error.message
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('[Background] Error sending error message:', chrome.runtime.lastError);
      }
    });
  }
}
