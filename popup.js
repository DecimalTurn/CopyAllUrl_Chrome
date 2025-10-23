// Get reference to the background service worker - Updated for Manifest V3
// Note: In Manifest V3, we can't get a direct reference to background page
// We'll use chrome.runtime.sendMessage to communicate instead

// Display number of copied URLs, message sent by background script
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse){
	if (typeof request.type != 'string') return;
	switch(request.type){
		case "copy":
			var nombre = (request.copied_url > 1) ? 's' : '';
			jQuery('#message').removeClass('error').html("<b>"+request.copied_url+"</b> url"+nombre+" successfully copied !");
			setTimeout(function(){window.close();}, 3000); // Close popup a few seconds after displaying message
			break;
		case "paste":
			// If error message is present, display it, otherwise close popup
			if (request.errorMsg) {
				jQuery('#message').addClass('error').html(request.errorMsg);
				return;
			}
			window.close();
			break;
	}
});

// Load google analytics
var _gaq = _gaq || [];
// Note: We'll need to handle analytics differently in Manifest V3
// For now, keeping the existing structure but this may need updating

/**
* Button management in popup - Updated for Manifest V3
*/
jQuery(function($){
	$('#actionCopy').on('click', function(e, fromDefaultAction){
		var gaEvent = {
			action: 'Copy',
			label: (fromDefaultAction === true) ? 'BrowserAction' : 'Popup',
			actionMeta: 'copy' // Simplified for now
		};
		
		// Get current window and send message to background script
		chrome.windows.getCurrent(function(win){
			chrome.runtime.sendMessage({
				action: 'copy',
				window: win,
				gaEvent: gaEvent
			});
		});
	});
	$('#actionPaste').on('click', function(e, fromDefaultAction){
		var gaEvent = {
			action: 'Paste',
			label: (fromDefaultAction === true) ? 'BrowserAction' : 'Popup',
			actionMeta: 'paste' // Simplified for now
		};
		
		chrome.runtime.sendMessage({
			action: 'paste',
			gaEvent: gaEvent
		});
	});
	$('#actionOption').click(function(e){
		_gaq.push(['_trackEvent', 'Internal link', 'Option', 'options.html']);
		chrome.tabs.create({url: 'options.html'});
	});
	$('#contribute a').click(function(e){
		_gaq.push(['_trackEvent', 'Internal link', 'Contribute', 'options.html#donate']);
		chrome.tabs.create({url: 'options.html#donate'});
	});
	
	// Default action
	var default_action = localStorage['default_action'] ? localStorage['default_action'] : "menu";
	if( default_action != "menu" ){
		// Hide buttons
		$('body>ul').hide();
		$('#message').css({'padding':'3px 0 5px'});
		
		// Trigger default action configured in options
		switch(default_action){
			case "copy":
				$('#actionCopy').trigger('click', [true]);
				break;
			case "paste":
				$('#actionPaste').trigger('click', [true]);
				break;
		}
	}
	
	// Show new version notification in options page
	chrome.runtime.sendMessage({action: 'checkRecentUpdate'}, function(response) {
		if (response && response.recentUpdate) {
			var content = "New version recently installed. Check the <a href=\"http://finalclap.github.io/CopyAllUrl_Chrome/\">changelog</a>.";
			$('#recently-updated').html(content).show().find('a').click(function(e){
				_gaq.push(['_trackEvent', 'External link', 'changelog recent update', $(this).attr('href')]);
				chrome.tabs.create({url: $(this).attr('href')});
			});
		}
	});
});