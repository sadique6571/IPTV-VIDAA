/* Hosted updates use a same-origin manifest and avoid interrupting playback. */
(function () {
  'use strict';
  var current = Number(document.querySelector('meta[name="iptv-build"]').content);
  var status = document.getElementById('update-status');
  var button = document.getElementById('check-update');
  var video = document.getElementById('video');
  var pending = null;
  var checking = false;
  var reloading = false;
  function show(message) { status.textContent = message; }
  function applyWhenIdle() {
    if (!pending || reloading) return;
    var active = document.activeElement;
    var editing = active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
    if ((window.IPTVBusy && window.IPTVBusy()) || (video.hasAttribute('src') && !video.ended) || editing || !document.getElementById('playlist-panel').hidden) {
      show('Update ' + pending.version + ' ready · applies after playback or editing');
      return;
    }
    // If the host exposes the new manifest before the new page, avoid a reload loop.
    if (new RegExp('(?:[?&])iptv-build=' + pending.build + '(?:&|$)').test(location.search)) {
      show('Update available · reopen IPTV if the hosting server is still updating');
      return;
    }
    reloading = true;
    show('Applying update ' + pending.version + '…');
    location.replace(location.pathname + '?iptv-build=' + pending.build + '&t=' + Date.now());
  }
  function check(manual) {
    if (checking || reloading) return;
    checking = true;
    if (manual) show('Checking for app update…');
    var request = new XMLHttpRequest();
    function failed() {
      checking = false;
      if (manual) show('Update check unavailable · try again later');
    }
    request.open('GET', 'version.json?t=' + Date.now(), true);
    request.timeout = 12000;
    request.onload = function () {
      checking = false;
      if (request.status !== 200) { failed(); return; }
      try {
        var next = JSON.parse(request.responseText);
        if (typeof next.build !== 'number' || next.build % 1 !== 0 || next.build < 1 || typeof next.version !== 'string') throw Error('Invalid version');
        if (next.build > current) { pending = next; applyWhenIdle(); }
        else { pending = null; if (manual) show('IPTV is up to date · ' + next.version); }
      } catch (error) { failed(); }
    };
    request.onerror = failed;
    request.ontimeout = failed;
    try { request.send(); } catch (error) { failed(); }
  }
  button.addEventListener('click', function () { check(true); });
  window.setTimeout(function () { check(false); }, 1500);
  window.setInterval(function () { check(false); }, 30 * 60 * 1000);
  window.setInterval(applyWhenIdle, 3000);
  video.addEventListener('ended', applyWhenIdle);
}());
