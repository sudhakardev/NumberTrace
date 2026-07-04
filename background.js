chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "pin-number",
    title: "Pin with NumberTrace",
    contexts: ["selection"]
  });
});

// Handle Context Menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "pin-number") {
    // Send message to content script in the active tab
    if (tab && tab.id) {
      chrome.tabs.sendMessage(tab.id, { 
        action: "capture_pin" 
      });
    }
  }
});

// Handle Keyboard Shortcuts
chrome.commands.onCommand.addListener((command) => {
  if (command === "pin_number") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0] && tabs[0].id) {
        chrome.tabs.sendMessage(tabs[0].id, { 
          action: "capture_pin" 
        });
      }
    });
  }
});
