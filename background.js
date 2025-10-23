// Import external scripts for service worker
importScripts('vendor/jquery-1.7.2_min.js', 'vendor/encoder.js');

/**
 * Clipboard operations - Updated for Manifest V3
 * Using content script for clipboard access
 */
Clipboard = {
	/**
	 * Write string to clipboard using content script
	 * @param {String} str String to copy to clipboard
	 * @param {Boolean} extended_mime Whether to copy HTML MIME type in addition to plain text
	 */
	write: async function(str, extended_mime) {
		if(str == '' || str == undefined){
			str = '<empty>';
		}
		
		try {
			// Get the active tab
			const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
			
			// Send message to content script to handle clipboard write
			const response = await chrome.tabs.sendMessage(tab.id, {
				action: 'writeClipboard',
				text: str,
				html: extended_mime ? str : null
			});
			
			if (!response.success) {
				console.error('Failed to write to clipboard:', response.error);
			}
		} catch (error) {
			console.error('Failed to write to clipboard:', error);
		}
	},
	
	/**
	 * Read from clipboard using content script
	 * @returns {Promise<String>} Content from clipboard
	 */
	read: async function() {
		try {
			// Get the active tab
			const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
			
			// Send message to content script to handle clipboard read
			const response = await chrome.tabs.sendMessage(tab.id, {
				action: 'readClipboard'
			});
			
			if (response.success) {
				return response.text || '';
			} else {
				console.error('Failed to read from clipboard:', response.error);
				return '';
			}
		} catch (error) {
			console.error('Failed to read from clipboard:', error);
			return '';
		}
	}
};

/**
* Object that handles actions (clicks on functionality links in popup.html)
*/
Action = {
	/**
	* Copy URLs from the specified window to clipboard
	* @param {Object} opt Options object
	* @param {Object} opt.window Window to copy URLs from
	* @param {Object} opt.gaEvent Data needed for GA event generation (action, label, actionMeta)
	*/
	copy: async function(opt){
		// By default, get all tabs from window opt.window
		var tabQuery = {windowId: opt.window.id};
		
		// If "Copy tabs from all windows" is checked, remove filter on current window
		try {
			if (localStorage["walk_all_windows"] == "true") {
				tabQuery.windowId = null;
			}
		} catch(ex) {}
		
		chrome.tabs.query(tabQuery, async function(tabs){
			// Get configuration
			var format = localStorage['format'] ? localStorage['format'] : 'text';
			var highlighted_tab_only = localStorage['highlighted_tab_only'] == 'true' ? true : false;
			var extended_mime = typeof localStorage['mime'] != 'undefined' && localStorage['mime'] == 'html' ? true : false;
			var outputText = '';
			
			// Filter tabs
			var tabs_filtered = [];
			for (var i=0; i < tabs.length; i++) {
				if( highlighted_tab_only && !tabs[i].highlighted ) continue;
				tabs_filtered.push(tabs[i]);
			}
			tabs = tabs_filtered;
			
			// Generate copied data
			if( format == 'html' ){
				outputText = CopyTo.html(tabs);
			} else if( format == 'custom' ) {
				outputText = CopyTo.custom(tabs);
			} else if( format == 'json' ) {
				outputText = CopyTo.json(tabs);
				extended_mime = false;
			} else {
				outputText = CopyTo.text(tabs);
				extended_mime = false;
			}
			
			// Copy URL list to clipboard
			await Clipboard.write(outputText, extended_mime);
			
			// Tell popup the number of URLs copied for display in popup
			chrome.runtime.sendMessage({type: "copy", copied_url: tabs.length});
			
			// Tracking event
			_gaq.push(['_setCustomVar', 3, 'ActionMeta', opt.gaEvent.actionMeta]);
			_gaq.push(['_trackEvent', 'Action', opt.gaEvent.action, opt.gaEvent.label, tabs.length]);
		});
	},
			
			// Indique à la popup le nombre d'URL copiées, pour affichage dans la popup
			chrome.runtime.sendMessage({type: "copy", copied_url: tabs.length});
			
			// Tracking event
			_gaq.push(['_setCustomVar', 3, 'ActionMeta', opt.gaEvent.actionMeta]);
			_gaq.push(['_trackEvent', 'Action', opt.gaEvent.action, opt.gaEvent.label, tabs.length]);
		});
	},
	
	/**
	* Open all URLs from clipboard in new tabs
	* @param {Object} opt Options object
	* @param {Object} opt.gaEvent Data needed for GA event generation (action, label, actionMeta)
	*/
	paste: async function(opt){
		var clipboardString = await Clipboard.read();
		
		// Extract URLs, either line by line or intelligent paste
		if( localStorage["intelligent_paste"] == "true" ){
			var urlList = clipboardString.match(/(https?|ftp|ssh|mailto):\/\/[a-z0-9\/:%_+.,#?!@&=-]+/gi);
		} else {
			var urlList = clipboardString.split("\n");
		}
		
		// If urlList is empty, show error message and exit
		if (urlList == null) {
			chrome.runtime.sendMessage({type: "paste", errorMsg: "No URL found in the clipboard"});
			return;
		}
		
		// Extract URL for HTML format lines (<a...>#url</a>)
		$.each(urlList, function(key, val){
			var matches = val.match(new RegExp('<a[^>]+href="([^"]+)"', 'i'));
			try{
				urlList[key] = matches[1];
			} catch(e){}
			
			urlList[key] = jQuery.trim(urlList[key]);
		});
		
		// Remove invalid URLs
		urlList = urlList.filter(function(url){
			if( url == "" || url == undefined ){
				return false;
			}
			return true;
		});
		
		// Open all URLs in tabs
		$.each(urlList, function(key, val){
			chrome.tabs.create({url: val});
		});
		
		// Tell popup to close
		chrome.runtime.sendMessage({type: "paste"});
		
		// Tracking event
		_gaq.push(['_setCustomVar', 3, 'ActionMeta', opt.gaEvent.actionMeta]);
		_gaq.push(['_trackEvent', 'Action', opt.gaEvent.action, opt.gaEvent.label, urlList.length]);
	}
};

/**
* Fonctions de copie des URL dans une chaîne de caractères
*/
CopyTo = {
	// Copie les URLs des onglets au format html
	html: function(tabs){
		var anchor = localStorage['anchor'] ? localStorage['anchor'] : 'url';
		var row_anchor = '';
		var s = '';
		for (var i=0; i < tabs.length; i++) {
			row_anchor = tabs[i].url;
			if( anchor == 'title' ){
				try{
					Encoder.EncodeType = "entity";
					row_anchor = Encoder.htmlEncode(tabs[i].title);
				} catch(ex){
					row_anchor = tabs[i].title;
				}
			}
			s += '<a href="'+tabs[i].url+'">'+row_anchor+'</a><br/>';
			s = s + "\n";
		}
		return s;
	},
	
	// Copie les URLs des onglets au format custom
	custom: function(tabs){
		var template = (localStorage['format_custom_advanced'] && localStorage['format_custom_advanced'] != '') ? localStorage['format_custom_advanced'] : null;
		if( template == null ){
			return 'ERROR : Row template is empty ! (see options page)';
		}
		var s = '';
		for (var i=0; i < tabs.length; i++) {
			var current_row   = template;
			var current_url   = tabs[i].url;
			var current_title = tabs[i].title;
			
			// Encodage (html entities) du title
			// try{
				// Encoder.EncodeType = "entity";
				// current_title = Encoder.htmlEncode(current_title);
			// } catch(ex){}
			
			// Injection des variables dans le template
			current_row = current_row.replace(/\$url/gi, current_url);
			current_row = current_row.replace(/\$title/gi, current_title);
			
			s += current_row;
		}
		return s;
	},
	
	// Copie les URLs des onglets au format texte
	text: function(tabs){
		var s = '';
		for (var i=0; i < tabs.length; i++) {
			s += tabs[i].url;
			s = s + "\n";
		}
		return s;
	},
	
	// Copie les URLs des onglets au format JSON
	json: function(tabs){
		var data = [];
		for (var i=0; i < tabs.length; i++) {
			data.push({url: tabs[i].url, title: tabs[i].title});
		}
		return JSON.stringify(data);
	}
};

/**
* Keyboard shortcut handling
*/
chrome.commands.onCommand.addListener(function(command){
	switch(command){
		case "copy":
			var gaEvent = {
				action: 'Copy',
				label: 'Command',
				actionMeta: AnalyticsHelper.getActionMeta("copy")
			};
			chrome.windows.getCurrent(function(win){
				Action.copy({window: win, gaEvent: gaEvent});
			});
			break;
		case "paste":
			var gaEvent = {
				action: 'Paste',
				label: 'Command',
				actionMeta: AnalyticsHelper.getActionMeta("paste")
			};
			Action.paste({gaEvent: gaEvent});
			break;
	}
});

/**
* Message handling from popup and other parts of the extension
*/
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
	if (request.action === 'copy') {
		Action.copy({window: request.window, gaEvent: request.gaEvent});
	} else if (request.action === 'paste') {
		Action.paste({gaEvent: request.gaEvent});
	} else if (request.action === 'checkRecentUpdate') {
		sendResponse({recentUpdate: UpdateManager.recentUpdate()});
	}
	return true; // Keep message channel open for async response
});

/**
* Update notification
*/
UpdateManager = {
	/** Informaion remplie par le callback runtime.onInstalled */
	runtimeOnInstalledStatus: null,
	
	/** (bool) Indique si une mise à jour de l'extension a eu lieu récemment */
	recentUpdate: function(){
		try {
			var timeDiff = new Date().getTime() - new Date(parseInt(localStorage['update_last_time'])).getTime();
			if (timeDiff < 1000*3600*24) {
				return true;
			}
		} catch (ex) {}
		return false;
	},
	
	/** Set the badge if an update occurred recently */
	setBadge: function(){
		if (!UpdateManager.recentUpdate()) {
			chrome.action.setBadgeText({text: ''});
			return;
		}
		chrome.action.setBadgeText({text: 'NEW'});
	}
};
UpdateManager.setBadge();
chrome.runtime.onInstalled.addListener(function(details){
	if (details.reason != 'update') {
		UpdateManager.runtimeOnInstalledStatus = "Not an update ("+details.reason+")"
		return;
	}
	
	if (details.previousVersion == chrome.runtime.getManifest().version) {
		UpdateManager.runtimeOnInstalledStatus = "Same version ("+details.previousVersion+")";
		return;
	}
	
	// Mémorisation date de la dernière mise à jour
	localStorage['update_last_time'] = new Date().getTime();
	localStorage['update_previous_version'] = details.previousVersion;
	UpdateManager.runtimeOnInstalledStatus = "Updated";
	
	// Mise à jour badge
	UpdateManager.setBadge();
	
	// Tracking event
	_gaq.push(['_trackEvent', 'Lifecycle', 'Update', details.previousVersion]);
	
	// Affichage de la notification
	chrome.notifications.create("cpau_update_notification", {
		type: "basic",
		title: "Copy All Urls updated",
		message: "New version installed : " + chrome.runtime.getManifest().version + ". Click to see new features.",
		iconUrl: "img/umbrella_128.png"
	}, function(notificationId){});
	chrome.notifications.onClicked.addListener(function(notificationId){
		if (notificationId == "cpau_update_notification") {
			_gaq.push(['_trackEvent', 'Internal link', 'Notification', 'http://finalclap.github.io/CopyAllUrl_Chrome/']);
			chrome.tabs.create({url: 'http://finalclap.github.io/CopyAllUrl_Chrome/'});
		}
	});
});

/**
* Fonctions utilitaires web analytics
*/
AnalyticsHelper = {
	/** Fonction qui récupère la clé de l'extension, pour récupérer des infos dessus (comme sa version) */
	getChromeExtensionKey: function(){
		var url = chrome.extension.getURL('stop');
		var matches = chrome.extension.getURL('stop').match(new RegExp("[a-z0-9_-]+://([a-z0-9_-]+)/stop","i"));
		return (matches[1] == undefined) ? false : matches[1];
	},
	
	/** Retourne une chaîne de caractère (objet json serialisé) qui contient des informations sur la configuration du plugin */
	getShortSettings: function(settings){
		if (settings == undefined) {
			settings = localStorage;
		}
		
		var shortSettings = {
			fm: localStorage['format'] ? localStorage['format'] : 'text',
			an: localStorage['anchor'] ? localStorage['anchor'] : 'url',
			da: localStorage['default_action'] ? localStorage['default_action'] : "menu",
			mm: localStorage['mime'] ? localStorage['mime'] : 'plaintext',
			hl: localStorage['highlighted_tab_only'] == "true" ? 1 : 0,
			ip: localStorage['intelligent_paste'] == "true" ? 1 : 0,
			ww: localStorage['walk_all_windows'] == "true" ? 1 : 0
		};
		
		return AnalyticsHelper.serialize(shortSettings);
	},
	
	/** Retourne un extrait de configuration pour le tracking des events de catégorie Action */
	getActionMeta: function(action){
		switch(action){
			case "copy":
				var shortSettings = {
					fm: localStorage['format'] ? localStorage['format'] : 'text',
					an: localStorage['anchor'] ? localStorage['anchor'] : 'url',
					mm: localStorage['mime'] ? localStorage['mime'] : 'plaintext',
					hl: localStorage['highlighted_tab_only'] == "true" ? 1 : 0,
					ww: localStorage['walk_all_windows'] == "true" ? 1 : 0
				};
				break;
			case "paste":
				var shortSettings = {
					ip: localStorage['intelligent_paste'] == "true" ? 1 : 0
				};
				break;
		}
		return AnalyticsHelper.serialize(shortSettings);
	},
	
	/** Serialise un objet pour transmission à ga. data doit être un tableau (array ou object) */
	serialize: function(data){
		var chunks = [];
		for (var i in data) {
			chunks.push(i+":"+data[i]);
		}
		var serialized = chunks.join(",");
		return serialized;
	},
	
	/** Load google analytics (ga.js) - Updated for service worker */
	gaLoad: function(){
		// Note: In Manifest V3 service workers, we can't manipulate DOM
		// GA loading will need to be handled differently or replaced with GA4
		// For now, keeping minimal analytics structure
		console.log('Analytics would be loaded here');
	},
	
	/** Google analytics account ID */
	gaAccount: 'UA-30512078-5'
};

// Load google analytics - Updated for service worker
var _gaq = _gaq || [];
_gaq.push(['_setAccount', AnalyticsHelper.gaAccount]);
_gaq.push(['_setCustomVar', 1, 'Version', chrome.runtime.getManifest().version, 2]);
_gaq.push(['_setCustomVar', 2, 'Settings', AnalyticsHelper.getShortSettings(), 2]);
_gaq.push(['_trackPageview']);
// Note: GA loading will need to be updated for service workers