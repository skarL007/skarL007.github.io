/*
 * Lodeward public site: theme toggle and copy-to-clipboard for commands. Nothing else.
 * No network requests, no cookies, no analytics. localStorage holds only the chosen theme.
 * Loaded synchronously in <head> so a stored theme applies before first paint.
 */
(function () {
  'use strict';

  var KEY = 'lodeward-site-theme';
  var root = document.documentElement;

  function readStored() {
    try {
      var value = window.localStorage.getItem(KEY);
      return value === 'light' || value === 'dark' ? value : null;
    } catch (e) {
      return null;
    }
  }

  function writeStored(value) {
    try {
      window.localStorage.setItem(KEY, value);
    } catch (e) {
      /* storage blocked: the toggle still works for this page view */
    }
  }

  function systemDark() {
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  function effectiveTheme() {
    var explicit = root.getAttribute('data-theme');
    if (explicit === 'light' || explicit === 'dark') return explicit;
    return systemDark() ? 'dark' : 'light';
  }

  var stored = readStored();
  if (stored) root.setAttribute('data-theme', stored);

  function syncToggle(button) {
    button.setAttribute('aria-pressed', effectiveTheme() === 'dark' ? 'true' : 'false');
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        if (document.execCommand('copy')) resolve();
        else reject(new Error('copy command refused'));
      } catch (err) {
        reject(err);
      } finally {
        document.body.removeChild(area);
      }
    });
  }

  function init() {
    var toggle = document.querySelector('[data-theme-toggle]');
    if (toggle) {
      syncToggle(toggle);
      toggle.hidden = false;
      toggle.addEventListener('click', function () {
        var next = effectiveTheme() === 'dark' ? 'light' : 'dark';
        root.setAttribute('data-theme', next);
        writeStored(next);
        syncToggle(toggle);
      });
      if (window.matchMedia) {
        var query = window.matchMedia('(prefers-color-scheme: dark)');
        var onChange = function () { syncToggle(toggle); };
        if (query.addEventListener) query.addEventListener('change', onChange);
        else if (query.addListener) query.addListener(onChange);
      }
    }

    var status = document.getElementById('copy-status');
    var buttons = document.querySelectorAll('[data-copy]');
    Array.prototype.forEach.call(buttons, function (button) {
      var idle = button.textContent;
      var timer = null;
      button.hidden = false;
      button.addEventListener('click', function () {
        var text = button.getAttribute('data-copy').replace(/\n/g, '\n');
        copyText(text).then(function () {
          button.textContent = button.getAttribute('data-done') || 'Copied';
          button.setAttribute('data-state', 'done');
          if (status) status.textContent = button.getAttribute('data-done-long') || button.textContent;
        }, function () {
          button.textContent = button.getAttribute('data-fail') || 'Copy failed';
          button.setAttribute('data-state', 'error');
          if (status) status.textContent = button.textContent;
        }).then(function () {
          window.clearTimeout(timer);
          timer = window.setTimeout(function () {
            button.textContent = idle;
            button.removeAttribute('data-state');
          }, 2000);
        });
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
