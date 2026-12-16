(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const video = $('#video');
  const state = { channels: [], filtered: [], category: 'All', query: '', current: -1, favorites: new Set(), hudTimer: 0 };
  const categories = ['All', 'Favorites', 'General', 'News', 'Sports', 'Kids', 'Islamic'];
  const favoriteKey = 'iptv-vidaa-favorites-v1';
  const recentKey = 'iptv-vidaa-last-channel-v1';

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
          id: attrs['tvg-id'] || ''
        };
      } else if (pending && !line.startsWith('#')) {
        channels.push({ ...pending, url: line });
        pending = null;
      }
    }
    return channels;
  }

  function safeText(value) { return String(value || '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
  function initials(name) { return name.split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase(); }

  function updateCategoryTabs() {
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
    return state.channels.filter((channel) => {
      const matchCategory = state.category === 'All' || (state.category === 'Favorites' ? state.favorites.has(channel.id || channel.url) : channel.group.toLowerCase() === state.category.toLowerCase());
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
      const logo = channel.logo ? `<span class="logo-fallback">${safeText(initials(channel.name))}</span><img loading="lazy" src="${safeText(channel.logo)}" alt="" onerror="this.remove()">` : `<span class="logo-fallback">${safeText(initials(channel.name))}</span>`;
      const selected = state.channels[state.current] === channel;
      return `<article class="channel-card focusable" role="listitem" tabindex="0" data-index="${index}" aria-current="${selected}">
        <span class="channel-logo">${logo}</span><span class="channel-name">${safeText(channel.name)}<small class="channel-group">${safeText(channel.group)}</small></span>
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
    video.load();
    video.src = channel.url;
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
    $('#now-title').textContent = 'Select a channel';
    $('#sidebar-title').textContent = 'Pick a channel';
    $('#hud-channel').textContent = 'LIVE TV';
    $('#player-placeholder').style.display = 'flex';
    setMessage('Choose a channel to start watching');
    renderChannels();
  }

  function changeChannel(step) {
    if (!state.channels.length) return;
    let next = state.current < 0 ? 0 : (state.current + step + state.channels.length) % state.channels.length;
    playChannel(state.channels[next]);
  }

  function togglePlay() {
    if (!video.src) return;
    if (video.paused) video.play().catch((error) => setMessage(error.message || 'Playback could not resume.', true)); else video.pause();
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
    const target = event.target;
    const textEntry = target instanceof HTMLInputElement && target.type !== 'range';
    if (textEntry) {
      if (code === 27 || event.key === 'Escape' || ((code === 8 || event.key === 'Backspace') && !target.value)) {
        target.blur();
        event.preventDefault();
        return;
      }
      return;
    }

    if (code === 8 || code === 27 || event.key === 'Escape' || event.key === 'Backspace') {
      if ($('#player-stage').classList.contains('hud-visible')) { $('#player-stage').classList.remove('hud-visible'); $('#channel-grid').querySelector('.channel-card')?.focus(); }
      else if (document.fullscreenElement) document.exitFullscreen?.();
      else if (document.activeElement === $('#search')) { $('#search').value = ''; $('#search').blur(); state.query = ''; renderChannels(); }
      else if (window.close) window.close();
      event.preventDefault();
      return;
    }
    if (code === 38 || event.key === 'ArrowUp') { event.preventDefault(); if (document.activeElement === $('#player-stage') || document.activeElement.closest?.('#player-stage')) changeChannel(-1); else moveFocus('up'); return; }
    if (code === 40 || event.key === 'ArrowDown') { event.preventDefault(); if (document.activeElement === $('#player-stage') || document.activeElement.closest?.('#player-stage')) changeChannel(1); else moveFocus('down'); return; }
    if (code === 37 || event.key === 'ArrowLeft') { event.preventDefault(); moveFocus('left'); return; }
    if (code === 39 || event.key === 'ArrowRight') { event.preventDefault(); moveFocus('right'); return; }
    if (code === 13 || event.key === 'Enter') {
      if (document.activeElement === $('#player-stage')) { togglePlay(); event.preventDefault(); }
      return;
    }
    if ([415, 463, 19, 32].includes(code) || event.key === ' ' || event.key.toLowerCase() === 'k') { event.preventDefault(); togglePlay(); return; }
    if (code === 413) { event.preventDefault(); stopPlayback(); return; }
    if (code === 427) { event.preventDefault(); changeChannel(1); return; }
    if (code === 428) { event.preventDefault(); changeChannel(-1); return; }
    if (code === 403) { const current = state.channels[state.current]; if (current) { event.preventDefault(); toggleFavorite(current); } }
  }

  function wireControls() {
    document.addEventListener('keydown', handleRemote, true);
    $('#search').addEventListener('input', (event) => { state.query = event.target.value; renderChannels(); });
    $('#refresh').addEventListener('click', () => location.reload());
    $('#exit').addEventListener('click', () => window.close());
    $('#play-pause').addEventListener('click', togglePlay);
    $('#stop').addEventListener('click', stopPlayback);
    $('#mute').addEventListener('click', () => { video.muted = !video.muted; $('#mute').textContent = video.muted ? '◖×' : '◖))'; });
    $('#volume').addEventListener('input', (event) => { video.volume = Number(event.target.value); video.muted = video.volume === 0; });
    $('#fullscreen').addEventListener('click', () => {
      const stage = $('#player-stage');
      if (document.fullscreenElement) document.exitFullscreen?.(); else stage.requestFullscreen?.();
    });
    video.addEventListener('play', () => { $('#play-pause').textContent = 'Ⅱ'; $('#player-error').hidden = true; });
    video.addEventListener('pause', () => { $('#play-pause').textContent = '▶'; });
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
    try {
      const response = await fetch('channels.m3u', { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      state.channels = parseM3u(await response.text());
      if (!state.channels.length) throw new Error('The channel list is empty.');
    } catch (error) {
      $('#category-title').textContent = 'Channel list unavailable';
      setMessage(`Could not load channels: ${error.message}`, true);
      return;
    }
    try { state.favorites = new Set(JSON.parse(localStorage.getItem(favoriteKey) || '[]')); } catch (_) { state.favorites = new Set(); }
    wireControls();
    updateCategoryTabs();
    renderChannels();
    const last = localStorage.getItem(recentKey);
    if (last) {
      const previous = state.channels.find((channel) => channel.id === last || channel.url === last);
      if (previous) { $('#now-title').textContent = previous.name; $('#sidebar-title').textContent = previous.name; }
    }
    document.querySelector('.category-tab')?.focus();
    if (video.canPlayType('application/vnd.apple.mpegurl')) setMessage('Select a channel to start watching');
    else setMessage('Choose a stream compatible with this TV. HLS support varies by VIDAA version.');
  }

  start();
})();
