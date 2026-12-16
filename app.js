(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const video = $('#video');
  const state = { channels: [], filtered: [], category: 'All', query: '', current: -1, favorites: new Set(), hudTimer: 0, view: 'Live TV', builtinText: '', lastProgressSave: 0, seeking: false };
  const favoriteKey = 'iptv-vidaa-favorites-v1';
  const recentKey = 'iptv-vidaa-last-channel-v1';
  const playlistKey = 'iptv-vidaa-custom-playlist-v1';
  const progressKey = 'iptv-vidaa-watch-progress-v1';

  const parseAttributes = (line) => {
    const result = {};
    const pattern = /([\w-]+)="([^"]*)"/g;
    let match;
    while ((match = pattern.exec(line))) result[match[1].toLowerCase()] = match[2];
    return result;
  };

  function parseM3u(text) {
    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const channels = [];
    let pending = null;
    for (const line of lines) {
      if (line.startsWith('#EXTINF:')) {
        const comma = line.lastIndexOf(',');
        const attrs = parseAttributes(line);
        pending = {
          name: comma >= 0 ? line.slice(comma + 1).trim() : (attrs['tvg-name'] || 'Channel'),
          logo: attrs['tvg-logo'] || '',
          group: attrs['group-title'] || 'General',
          id: attrs['tvg-id'] || '',
          description: attrs['tvg-description'] || attrs.description || ''
        };
      } else if (pending && line.startsWith('#EXTVLCOPT:sub-file=')) {
        const subtitle = line.slice('#EXTVLCOPT:sub-file='.length);
        pending.subtitle = subtitle;
        pending.subtitleLanguage = 'en';
        pending.subtitleLabel = 'External subtitle';
      } else if (pending && !line.startsWith('#')) {
        channels.push(Object.assign({}, pending, { url: line }));
        pending = null;
      }
    }
    return channels;
  }

  function readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('File read failed'));
      reader.readAsText(file);
    });
  }

  function safeText(value) { return String(value || '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
  function initials(name) { return name.split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase(); }

  function isVod(channel) { return /\b(movie|movies|film|films|series|vod|shorts?)\b/i.test(channel.group); }
  function viewChannels() { return state.channels.filter((channel) => state.view === 'Movies & Series' ? isVod(channel) : !isVod(channel)); }
  function hasProgress(channel) {
    try {
      const item = JSON.parse(localStorage.getItem(progressKey) || '{}')[channel.id || channel.url];
      return !!(item && item.position > 10 && item.duration > item.position + 15);
    } catch (_) { return false; }
  }
  function categoryNames() { return ['All', 'Favorites', ...(state.view === 'Movies & Series' ? ['Continue Watching'] : []), ...new Set(viewChannels().map((channel) => channel.group).filter(Boolean))]; }

  function updateCategoryTabs() {
    const categories = categoryNames();
    if (!categories.includes(state.category)) state.category = 'All';
    const container = $('#categories');
    container.innerHTML = categories.map((category) => `<button class="category-tab focusable" type="button" data-category="${safeText(category)}" aria-pressed="${state.category === category}">${safeText(category)}</button>`).join('');
    container.querySelectorAll('.category-tab').forEach((button) => button.addEventListener('click', () => {
      state.category = button.dataset.category;
      updateCategoryTabs();
      renderChannels();
      $('#category-title').textContent = state.category === 'All' ? 'All Channels' : state.category;
    }));
  }

  function filteredChannels() {
    const query = state.query.trim().toLowerCase();
    return viewChannels().filter((channel) => {
      const matchCategory = state.category === 'All' || (state.category === 'Favorites' ? state.favorites.has(channel.id || channel.url) : state.category === 'Continue Watching' ? hasProgress(channel) : channel.group.toLowerCase() === state.category.toLowerCase());
      const matchQuery = !query || channel.name.toLowerCase().includes(query) || channel.group.toLowerCase().includes(query);
      return matchCategory && matchQuery;
    });
  }

  function renderChannels() {
    state.filtered = filteredChannels();
    const grid = $('#channel-grid');
    $('#channel-count').textContent = `${state.filtered.length} channels`;
    $('#empty-state').hidden = state.filtered.length !== 0;
    grid.innerHTML = state.filtered.map((channel, index) => {
      const key = channel.id || channel.url;
      const favorite = state.favorites.has(key);
      const resumeLabel = isVod(channel) && hasProgress(channel) ? '<small class="resume-tag">CONTINUE</small>' : '';
      const logo = channel.logo ? `<span class="logo-fallback">${safeText(initials(channel.name))}</span><img loading="lazy" src="${safeText(channel.logo)}" alt="" onerror="this.remove()">` : `<span class="logo-fallback">${safeText(initials(channel.name))}</span>`;
      const selected = state.channels[state.current] === channel;
      return `<article class="channel-card focusable" role="listitem" tabindex="0" data-index="${index}" aria-current="${selected}">
        <span class="channel-logo">${logo}</span><span class="channel-name">${safeText(channel.name)}${resumeLabel}<small class="channel-group">${safeText(channel.group)}</small></span>
        <button class="favorite focusable" type="button" aria-label="${favorite ? 'Remove from' : 'Add to'} favorites: ${safeText(channel.name)}" aria-pressed="${favorite}" data-favorite="${safeText(key)}">♥</button>
      </article>`;
    }).join('');
    grid.querySelectorAll('.channel-card').forEach((card) => {
      const channel = state.filtered[Number(card.dataset.index)];
      card.addEventListener('click', (event) => { if (!event.target.closest('.favorite')) playChannel(channel); });
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.keyCode === 13) { event.preventDefault(); playChannel(channel); }
      });
      card.querySelector('.favorite').addEventListener('click', (event) => {
        event.stopPropagation(); toggleFavorite(channel);
      });
    });
  }

  function toggleFavorite(channel) {
    const key = channel.id || channel.url;
    if (state.favorites.has(key)) state.favorites.delete(key); else state.favorites.add(key);
    try { localStorage.setItem(favoriteKey, JSON.stringify([...state.favorites])); } catch (_) { /* Storage may be unavailable on older TV firmware. */ }
    renderChannels();
    const replacement = [...document.querySelectorAll('.channel-card')].find((card) => state.filtered[Number(card.dataset.index)] === channel);
    if (replacement) replacement.focus();
  }

  function setMessage(message, error = false) {
    $('#player-message').textContent = message;
    $('#player-error').hidden = !error;
    $('#player-error').textContent = error ? message : '';
  }

  async function playChannel(channel) {
    if (!channel || !channel.url) return;
    const original = state.channels.findIndex((item) => item.url === channel.url);
    state.current = original;
    $('#now-title').textContent = channel.name;
    $('#sidebar-title').textContent = channel.name;
    $('#hud-channel').textContent = channel.name;
    $('#category-title').textContent = `${channel.group} · ${channel.name}`;
    $('#player-placeholder').style.display = 'none';
    $('#player-error').hidden = true;
    $('#player-stage').classList.add('hud-visible');
    state.hudTimer = window.setTimeout(() => $('#player-stage').classList.remove('hud-visible'), 5000);
    video.pause();
    video.removeAttribute('src');
    video.querySelectorAll('track').forEach((track) => track.remove());
    video.load();
    video.src = channel.url;
    $('#timeline').value = '0';
    $('#timeline').disabled = true;
    $('#elapsed').textContent = isVod(channel) ? '00:00' : 'LIVE';
    $('#remaining').textContent = '--:--';
    video.playbackRate = Number($('#speed').value) || 1;
    if (isVod(channel)) {
      try {
        const saved = JSON.parse(localStorage.getItem(progressKey) || '{}');
        const progress = saved[channel.id || channel.url];
        if (progress && progress.position > 10 && progress.duration > progress.position + 15) {
          video.addEventListener('loadedmetadata', function restorePosition() {
            video.removeEventListener('loadedmetadata', restorePosition);
            video.currentTime = progress.position;
          });
        }
      } catch (_) { /* Resume is optional. */ }
    }
    if (channel.subtitle) {
      const track = document.createElement('track');
      track.kind = 'subtitles';
      track.label = channel.subtitleLabel || 'Subtitle';
      track.srclang = channel.subtitleLanguage || 'en';
      track.src = channel.subtitle;
      track.default = true;
      video.appendChild(track);
    }
    renderChannels();
    try { await video.play(); setMessage(''); }
    catch (error) { setMessage(error && error.message ? `Could not start this stream: ${error.message}` : 'Could not start this stream. Check the channel source or TV network.', true); }
    try { localStorage.setItem(recentKey, channel.id || channel.url); } catch (_) { /* Optional. */ }
    $('#player-stage').focus();
  }

  function stopPlayback() {
    video.pause();
    video.removeAttribute('src');
    video.load();
    state.current = -1;
    $('#timeline').value = '0';
    $('#timeline').disabled = true;
    $('#elapsed').textContent = 'LIVE';
    $('#remaining').textContent = '--:--';
    $('#now-title').textContent = 'Select a channel';
    $('#sidebar-title').textContent = 'Pick a channel';
    $('#hud-channel').textContent = 'LIVE TV';
    $('#player-placeholder').style.display = 'flex';
    setMessage('Choose a channel to start watching');
    renderChannels();
  }

  function changeChannel(step) {
    const list = viewChannels();
    if (!list.length) return;
    const currentUrl = state.current >= 0 && state.channels[state.current] ? state.channels[state.current].url : '';
    const current = list.findIndex((channel) => channel.url === currentUrl);
    const next = current < 0 ? 0 : (current + step + list.length) % list.length;
    playChannel(list[next]);
  }

  function togglePlay() {
    if (!video.src) return;
    if (video.paused) video.play().catch((error) => setMessage(error.message || 'Playback could not resume.', true)); else video.pause();
  }

  function formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) return '--:--';
    const value = Math.floor(seconds);
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const rest = value % 60;
    const pad = (number) => number < 10 ? `0${number}` : String(number);
    return hours ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
  }

  function updateTimeline(saveProgress) {
    const channel = state.channels[state.current];
    const timeline = $('#timeline');
    const duration = video.duration;
    if (!channel || !isVod(channel) || !isFinite(duration) || duration <= 0) {
      timeline.disabled = true;
      $('#elapsed').textContent = channel && !isVod(channel) ? 'LIVE' : '00:00';
      $('#remaining').textContent = '--:--';
      return;
    }
    timeline.disabled = false;
    if (!state.seeking) timeline.value = String(Math.round((video.currentTime / duration) * 1000));
    $('#elapsed').textContent = formatTime(video.currentTime);
    $('#remaining').textContent = formatTime(duration);
    if (saveProgress && Date.now() - state.lastProgressSave > 15000 && video.currentTime > 0) {
      state.lastProgressSave = Date.now();
      try {
        const saved = JSON.parse(localStorage.getItem(progressKey) || '{}');
        saved[channel.id || channel.url] = { position: video.currentTime, duration, title: channel.name, updated: Date.now() };
        localStorage.setItem(progressKey, JSON.stringify(saved));
      } catch (_) { /* Storage may be full or disabled. */ }
    }
  }

  function moveFocus(direction) {
    const nodes = [...document.querySelectorAll('.focusable')].filter((node) => node.offsetWidth && node.offsetHeight && !node.disabled);
    const current = document.activeElement;
    if (!nodes.includes(current)) { (nodes[0] || $('#channel-grid')).focus(); return; }
    const a = current.getBoundingClientRect();
    const ax = a.left + a.width / 2;
    const ay = a.top + a.height / 2;
    let winner = null;
    let best = Infinity;
    for (const node of nodes) {
      if (node === current) continue;
      const r = node.getBoundingClientRect();
      const dx = r.left + r.width / 2 - ax;
      const dy = r.top + r.height / 2 - ay;
      const primary = direction === 'left' ? -dx : direction === 'right' ? dx : direction === 'up' ? -dy : dy;
      if (primary <= 1) continue;
      const secondary = direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx);
      const score = primary + secondary * 1.8;
      if (score < best) { best = score; winner = node; }
    }
    if (winner) { winner.focus(); winner.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }

  function handleRemote(event) {
    const code = event.keyCode || event.which;
    const key = event.key || '';
    const target = event.target;
    const rangeEntry = target instanceof HTMLInputElement && target.type === 'range';
    const selectEntry = target instanceof HTMLSelectElement;
    if ((rangeEntry || selectEntry) && [37, 38, 39, 40].includes(code)) return;
    const textEntry = target instanceof HTMLInputElement && target.type !== 'range';
    if (textEntry) {
      if (code === 27 || key === 'Escape' || ((code === 8 || key === 'Backspace') && !target.value)) {
        target.blur();
        event.preventDefault();
        return;
      }
      return;
    }

    if (code === 8 || code === 27 || key === 'Escape' || key === 'Backspace') {
      if ($('#player-stage').classList.contains('hud-visible')) {
        $('#player-stage').classList.remove('hud-visible');
        const firstCard = $('#channel-grid').querySelector('.channel-card');
        if (firstCard) firstCard.focus();
      }
      else if (document.fullscreenElement || document.webkitFullscreenElement) {
        if (document.exitFullscreen) document.exitFullscreen(); else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      }
      else if (!$('#playlist-panel').hidden) { $('#playlist-panel').hidden = true; $('#sources').focus(); }
      else if (document.activeElement === $('#search')) { $('#search').value = ''; $('#search').blur(); state.query = ''; renderChannels(); }
      else if (window.close) window.close();
      event.preventDefault();
      return;
    }
    const active = document.activeElement;
    const inPlayer = active === $('#player-stage') || (active && active.closest && active.closest('#player-stage'));
    if (code === 38 || key === 'ArrowUp') { event.preventDefault(); if (inPlayer) changeChannel(-1); else moveFocus('up'); return; }
    if (code === 40 || key === 'ArrowDown') { event.preventDefault(); if (inPlayer) changeChannel(1); else moveFocus('down'); return; }
    if (code === 37 || key === 'ArrowLeft') { event.preventDefault(); moveFocus('left'); return; }
    if (code === 39 || key === 'ArrowRight') { event.preventDefault(); moveFocus('right'); return; }
    if (code === 13 || key === 'Enter') {
      if (document.activeElement === $('#player-stage')) { togglePlay(); event.preventDefault(); }
      return;
    }
    if ([415, 463, 19, 32].includes(code) || key === ' ' || key.toLowerCase() === 'k') { event.preventDefault(); togglePlay(); return; }
    if (code === 413) { event.preventDefault(); stopPlayback(); return; }
    if (code === 427) { event.preventDefault(); changeChannel(1); return; }
    if (code === 428) { event.preventDefault(); changeChannel(-1); return; }
    if (code === 403) { const current = state.channels[state.current]; if (current) { event.preventDefault(); toggleFavorite(current); } }
  }

  function wireControls() {
    document.addEventListener('keydown', handleRemote, true);
    $('#search').addEventListener('input', (event) => { state.query = event.target.value; renderChannels(); });
    const setView = (view) => {
      state.view = view;
      state.category = 'All';
      $('#live-tab').setAttribute('aria-pressed', String(view === 'Live TV'));
      $('#vod-tab').setAttribute('aria-pressed', String(view === 'Movies & Series'));
      $('#category-title').textContent = view === 'Live TV' ? 'All Channels' : 'Movies & Series';
      updateCategoryTabs();
      renderChannels();
    };
    $('#live-tab').addEventListener('click', () => setView('Live TV'));
    $('#vod-tab').addEventListener('click', () => setView('Movies & Series'));
    $('#sources').addEventListener('click', () => {
      const panel = $('#playlist-panel');
      panel.hidden = !panel.hidden;
      if (!panel.hidden) $('#playlist-url').focus();
    });
    const usePlaylist = (text, source) => {
      const list = parseM3u(text);
      if (!list.length) { $('#playlist-status').textContent = 'No playable channels were found in this M3U.'; return false; }
      state.channels = list;
      state.category = 'All';
      state.query = '';
      $('#search').value = '';
      if (state.current >= 0) stopPlayback();
      try { localStorage.setItem(playlistKey, text); } catch (_) { /* Device storage can be disabled. */ }
      $('#playlist-status').textContent = `${list.length} entries loaded from ${source}.`;
      updateCategoryTabs();
      renderChannels();
      if (!viewChannels().length && list.some(isVod)) setView('Movies & Series');
      return true;
    };
    $('#load-url').addEventListener('click', async () => {
      const url = $('#playlist-url').value.trim();
      if (!/^https?:\/\//i.test(url)) { $('#playlist-status').textContent = 'Enter an HTTP or HTTPS M3U URL.'; return; }
      $('#playlist-status').textContent = 'Loading playlist…';
      try {
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        usePlaylist(await response.text(), 'playlist URL');
      } catch (error) {
        $('#playlist-status').textContent = `Could not load playlist. The host may block browser access (CORS), or the URL may be unavailable. ${error.message}`;
      }
    });
    $('#playlist-file').addEventListener('change', async (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      try { usePlaylist(await readFile(file), file.name); }
      catch (error) { $('#playlist-status').textContent = `Could not read ${file.name}: ${error.message}`; }
      event.target.value = '';
    });
    $('#restore-list').addEventListener('click', () => usePlaylist(state.builtinText, 'built-in playlist'));
    $('#refresh').addEventListener('click', () => location.reload());
    $('#exit').addEventListener('click', () => window.close());
    $('#play-pause').addEventListener('click', togglePlay);
    $('#speed').addEventListener('change', (event) => { video.playbackRate = Number(event.target.value) || 1; });
    $('#timeline').addEventListener('input', () => { state.seeking = true; const duration = video.duration; if (isFinite(duration)) { const position = Number($('#timeline').value) / 1000 * duration; $('#elapsed').textContent = formatTime(position); } });
    $('#timeline').addEventListener('change', () => { const duration = video.duration; if (isFinite(duration)) video.currentTime = Number($('#timeline').value) / 1000 * duration; state.seeking = false; updateTimeline(false); });
    $('#captions').addEventListener('click', () => {
      const tracks = [...video.textTracks];
      if (!tracks.length) { setMessage('This source has no external subtitle track.'); return; }
      const enabled = tracks.some((track) => track.mode === 'showing');
      tracks.forEach((track) => { track.mode = enabled ? 'disabled' : 'showing'; });
      $('#captions').setAttribute('aria-pressed', String(!enabled));
    });
    $('#stop').addEventListener('click', stopPlayback);
    $('#mute').addEventListener('click', () => { video.muted = !video.muted; $('#mute').textContent = video.muted ? '◖×' : '◖))'; });
    $('#volume').addEventListener('input', (event) => { video.volume = Number(event.target.value); video.muted = video.volume === 0; });
    $('#fullscreen').addEventListener('click', () => {
      const stage = $('#player-stage');
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        if (document.exitFullscreen) document.exitFullscreen(); else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } else if (stage.requestFullscreen) stage.requestFullscreen(); else if (stage.webkitRequestFullscreen) stage.webkitRequestFullscreen();
    });
    video.addEventListener('play', () => { $('#play-pause').textContent = 'Ⅱ'; $('#player-error').hidden = true; });
    video.addEventListener('pause', () => { $('#play-pause').textContent = '▶'; });
    video.addEventListener('loadedmetadata', () => updateTimeline(false));
    video.addEventListener('timeupdate', () => updateTimeline(true));
    video.addEventListener('ended', () => {
      const channel = state.channels[state.current];
      if (channel && isVod(channel)) {
        try { const saved = JSON.parse(localStorage.getItem(progressKey) || '{}'); delete saved[channel.id || channel.url]; localStorage.setItem(progressKey, JSON.stringify(saved)); } catch (_) { /* Optional. */ }
        renderChannels();
      }
    });
    window.addEventListener('beforeunload', () => updateTimeline(true));
    video.addEventListener('error', () => {
      const error = video.error;
      const detail = error && error.code ? `Media error ${error.code}` : 'This TV could not decode the stream.';
      setMessage(`${detail}. Try another channel or check the stream format.`, true);
    });
    video.addEventListener('waiting', () => { if (video.src) setMessage('Buffering…'); });
    video.addEventListener('playing', () => { $('#player-error').hidden = true; $('#player-message').textContent = ''; });
    $('#player-stage').addEventListener('mousemove', () => {
      $('#player-stage').classList.add('hud-visible');
      clearTimeout(state.hudTimer);
      state.hudTimer = window.setTimeout(() => $('#player-stage').classList.remove('hud-visible'), 5000);
    });
  }

  async function start() {
    const agent = navigator.userAgent || '';
    const engineMatch = agent.match(/(?:Chrome|Chromium)\/(\d+)/i);
    const engine = engineMatch ? `Chromium ${engineMatch[1]}` : (/Opera|Presto/i.test(agent) ? 'Opera/Presto engine' : 'unidentified web engine');
    const supportsHls = !!(video.canPlayType('application/vnd.apple.mpegurl') || video.canPlayType('application/x-mpegURL'));
    $('#compatibility').textContent = `${engine} · HLS ${supportsHls ? 'reported' : 'not reported'} · MSE ${window.MediaSource ? 'available' : 'unavailable'}`;
    try {
      const response = await fetch('channels.m3u', { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      state.builtinText = await response.text();
      state.channels = parseM3u(state.builtinText);
      if (!state.channels.length) throw new Error('The channel list is empty.');
    } catch (error) {
      $('#category-title').textContent = 'Channel list unavailable';
      setMessage(`Could not load channels: ${error.message}`, true);
      return;
    }
    try { state.favorites = new Set(JSON.parse(localStorage.getItem(favoriteKey) || '[]')); } catch (_) { state.favorites = new Set(); }
    try {
      const saved = localStorage.getItem(playlistKey);
      if (saved) { const custom = parseM3u(saved); if (custom.length) state.channels = custom; }
    } catch (_) { /* Fall back to the bundled list. */ }
    wireControls();
    updateCategoryTabs();
    renderChannels();
    const last = localStorage.getItem(recentKey);
    if (last) {
      const previous = state.channels.find((channel) => channel.id === last || channel.url === last);
      if (previous) { $('#now-title').textContent = previous.name; $('#sidebar-title').textContent = previous.name; }
    }
    const firstCategory = document.querySelector('.category-tab');
    if (firstCategory) firstCategory.focus();
    if (video.canPlayType('application/vnd.apple.mpegurl')) setMessage('Select a channel to start watching');
    else setMessage('Choose a stream compatible with this TV. HLS support varies by VIDAA version.');
  }

  start();
})();
