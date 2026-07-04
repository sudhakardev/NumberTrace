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

NumberTrace now operates with a fast, lightweight UI client (Chrome Extension) and a powerful NLP backend (Python). You must run both for the tool to work.

### 1. Start the Python Backend
1. Clone this repository.
2. Navigate to the `server` directory: `cd NumberTrace/server`
3. Install the dependencies: `pip install -r requirements.txt`
4. Start the FastAPI server: `uvicorn main:app --reload`
5. The server will run on `http://localhost:8000`.

### 2. Install the Chrome Extension
1. Open Google Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** in the top right corner.
3. Click **Load unpacked**.
4. Select the main `NumberTrace` repository folder.

## Usage

1. Highlight a number or a phrase containing a number on any webpage.
2. Press **Alt+Shift+P** (or use the right-click context menu "Pin with NumberTrace").
3. A widget will appear displaying the pinned number.
4. Go to another tab and pin a second number. The widget will display the absolute difference, percentage variance, and any contextual warnings.
5. Hover over a pin to delete it individually, or use the Clear button to reset the session.

## Architecture

- **Python/FastAPI Backend:** Handles complex natural language parsing, semantic tagging, and reconciliation logic.
- **Manifest V3:** Adheres to the latest Chrome extension standards for the client UI.
- **Vanilla JS/CSS:** No external dependencies. UI is built natively.
- **chrome.storage.local:** State is managed locally across tabs.
- **Shadow DOM:** Used in `content.js` to isolate the widget's CSS from the host page.

## License

MIT
