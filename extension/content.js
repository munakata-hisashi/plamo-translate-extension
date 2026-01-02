// Content script for displaying translation results

console.log('[Content] PLaMo Translate content script loaded');

let translationPopup = null;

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
