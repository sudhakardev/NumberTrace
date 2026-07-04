# ✨ NumberTrace

**NumberTrace** is an ultra-powerful, cross-tab number reconciliation tool built for data analysts, accountants, and anyone who constantly needs to compare numbers across different web pages.

Instead of staring at a dashboard and a spreadsheet on another monitor trying to spot differences, NumberTrace allows you to "pin" numbers with a hotkey. It instantly injects a sleek, 3D Glassmorphism dashboard directly into your webpage that syncs live across all your tabs, calculating absolute variances, percentage differences, and semantic mismatches on the fly.

## 🚀 Features

- **Live In-Page Floating Dashboard:** A draggable, frosted-glass widget injected directly into the webpage using isolated `Shadow DOM`. No popups required.
- **Cross-Tab Synchronization:** Pin a number on Tab A, switch to Tab B, and the dashboard is right there waiting for you, live-syncing the reconciliation data.
- **Advanced NLP Number Parsing:** Automatically handles complex accounting formats like `(1,250)`, percentages like `45%`, and extracts word multipliers (e.g. `2.5 million` parses as `2,500,000`) based on adjacent text context.
- **Semantic Mismatch Detection:** If you accidentally compare `GAAP` to `Non-GAAP`, `Gross` to `Net`, or a value in USD to a value in EUR, the engine scans the surrounding context and warns you.
- **Magic Formula Engine:** Pin 3 numbers, and NumberTrace automatically detects if two of them sum up to the third (e.g. `Pin A + Pin B = Pin C`). Huge time-saver for verifying subtotals!
- **One-Click Summary Export:** Instantly copy a perfectly formatted Markdown summary of your active reconciliation directly to your clipboard for Slack or email.
- **Ultra 3D UI:** Features premium Glassmorphism aesthetics with dynamic 3D perspective hover effects on your pinned cards.

## 🛠️ Installation (Developer Mode)

Since this is an unpackaged extension, you can install it directly from the source code:

1. Clone or download this repository to your local machine.
2. Open Google Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** using the toggle switch in the top right corner.
4. Click the **Load unpacked** button in the top left.
5. Select the `NumberTrace` folder you just downloaded.
6. The extension is now installed! Pin it to your toolbar for easy access.

## 🎯 How to Use

1. **Pin a Number:** Highlight any number (or phrase containing a number like "2.5 million") on a webpage and press **Alt+Shift+P** (or Right-Click -> "Pin with NumberTrace").
2. **Watch the Magic:** The floating dashboard will appear. 
3. **Reconcile:** Go to another tab and pin a second number. The dashboard will instantly calculate the difference and analyze the context strings for errors.
4. **Manage Pins:** Hover over any pinned card in the dashboard to delete it, or click "Clear" to start a fresh session.

## 💻 Tech Stack

- **Manifest V3** Chrome Extension
- Vanilla HTML / CSS / JavaScript
- **No external dependencies** (No frameworks, pure speed)
- `chrome.storage.local` for private, secure offline state management
- Web Components (`Shadow DOM`) for style isolation

---
*Built to make data reconciliation effortless.*
