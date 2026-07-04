# NumberTrace

NumberTrace is a Chrome extension designed to help data analysts and accountants reconcile numbers across different web pages. 

By pinning numbers on different tabs, the extension computes the variance and flags potential semantic mismatches (e.g., comparing GAAP to Non-GAAP figures). The active reconciliation is displayed via a floating widget injected into the page.

## Features

- **Cross-Tab Synchronization:** Pin a number on one tab, and the active reconciliation state persists and updates across all other open tabs.
- **Context-Aware Parsing:** Handles accounting negatives `(1,250)`, percentages, and textual scale multipliers (e.g., `2.5 million` parses as `2,500,000`). It extracts the surrounding sentence for context.
- **Semantic Analysis:** Analyzes the context surrounding pinned numbers to warn against mismatched concepts (e.g., Gross vs Net, USD vs EUR, YoY vs MoM).
- **Subtotal Verification:** When three numbers are pinned, the tool automatically checks if two of the values sum up to the third.
- **In-Page UI:** Renders a floating, draggable dashboard within the active tab using the Shadow DOM to prevent style conflicts with the host page.
- **Summary Export:** Copy the current reconciliation summary to the clipboard in markdown format.

## Installation

To install NumberTrace locally for development:

1. Clone this repository.
2. Open Google Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** in the top right corner.
4. Click **Load unpacked**.
5. Select the cloned repository folder.

## Usage

1. Highlight a number or a phrase containing a number on any webpage.
2. Press **Alt+Shift+P** (or use the right-click context menu "Pin with NumberTrace").
3. A widget will appear displaying the pinned number.
4. Go to another tab and pin a second number. The widget will display the absolute difference, percentage variance, and any contextual warnings.
5. Hover over a pin to delete it individually, or use the Clear button to reset the session.

## Architecture

- **Manifest V3:** Adheres to the latest Chrome extension standards.
- **Vanilla JS/CSS:** No external dependencies. UI is built natively.
- **chrome.storage.local:** State is managed locally.
- **Shadow DOM:** Used in `content.js` to isolate the widget's CSS from the host page.

## License

MIT
