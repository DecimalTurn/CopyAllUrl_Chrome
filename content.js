/**
 * Content script for handling clipboard operations in Manifest V3
 * This script will be injected into web pages to handle clipboard access
 */

// Listen for messages from the background script
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
    if (request.action === 'writeClipboard') {
        writeToClipboard(request.text, request.html).then(result => {
            sendResponse({success: result});
        }).catch(error => {
            sendResponse({success: false, error: error.message});
        });
        return true; // Keep message channel open for async response
    } else if (request.action === 'readClipboard') {
        readFromClipboard().then(text => {
            sendResponse({success: true, text: text});
        }).catch(error => {
            sendResponse({success: false, error: error.message});
        });
        return true; // Keep message channel open for async response
    }
});

/**
 * Write text to clipboard using the modern Clipboard API
 * @param {string} text - Plain text to write
 * @param {string} html - HTML content to write (optional)
 * @returns {Promise<boolean>} - Success status
 */
async function writeToClipboard(text, html) {
    try {
        if (html) {
            // Write both HTML and plain text
            await navigator.clipboard.write([
                new ClipboardItem({
                    'text/html': new Blob([html], {type: 'text/html'}),
                    'text/plain': new Blob([text], {type: 'text/plain'})
                })
            ]);
        } else {
            // Write plain text only
            await navigator.clipboard.writeText(text);
        }
        return true;
    } catch (error) {
        console.error('Failed to write to clipboard:', error);
        // Fallback for older browsers or when clipboard API fails
        return fallbackCopyToClipboard(text);
    }
}

/**
 * Read text from clipboard using the modern Clipboard API
 * @returns {Promise<string>} - Text from clipboard
 */
async function readFromClipboard() {
    try {
        const text = await navigator.clipboard.readText();
        return text;
    } catch (error) {
        console.error('Failed to read from clipboard:', error);
        // Fallback for older browsers
        return fallbackReadFromClipboard();
    }
}

/**
 * Fallback method for copying to clipboard using execCommand
 * @param {string} text - Text to copy
 * @returns {boolean} - Success status
 */
function fallbackCopyToClipboard(text) {
    try {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        const result = document.execCommand('copy');
        document.body.removeChild(textArea);
        return result;
    } catch (error) {
        console.error('Fallback copy failed:', error);
        return false;
    }
}

/**
 * Fallback method for reading from clipboard using execCommand
 * @returns {string} - Text from clipboard
 */
function fallbackReadFromClipboard() {
    try {
        const textArea = document.createElement('textarea');
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        document.execCommand('paste');
        const text = textArea.value;
        document.body.removeChild(textArea);
        return text;
    } catch (error) {
        console.error('Fallback paste failed:', error);
        return '';
    }
}