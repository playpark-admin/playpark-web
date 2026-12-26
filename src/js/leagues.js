(() => {
  'use strict';
  const endpoint = 'https://firestore.googleapis.com/v1/projects/pplm-72a8a/databases/(default)/documents:runQuery';
  const documentPrefix = 'projects/pplm-72a8a/databases/(default)/documents/leagues/';
  const fields = ['title', 'division', 'parkName', 'host', 'organizer', 'startDate', 'endDate', 'status', 'settings.showLeague'];
  const statuses = ['작성중', '접수중', '접수 완료', '조편성 완료', '대회중', '대회 종료', '취소'];
  const pageSize = 10;
  const form = document.getElementById('leagueFilters');
  const search = document.getElementById('leagueSearch');
  const status = document.getElementById('leagueStatus');
  const items = document.getElementById('leagueItems');
  const region = document.getElementById('leagueRegion');
  const message = document.getElementById('leagueMessage');
  const count = document.getElementById('leagueCount');
  const refresh = document.getElementById('refreshLeagues');
  const pagination = document.getElementById('leaguePagination');
  const pageLabel = document.getElementById('leaguePage');
  const previous = document.getElementById('previousLeagues');
  const next = document.getElementById('nextLeagues');
  let leagues = [];
  let page = 1;
  let loaded = false;
  let loading = false;
  let filters = { q: '', status: '' };

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function stringField(fields, key) {
    return typeof fields[key]?.stringValue === 'string' ? fields[key].stringValue.trim() : '';
  }
  function decode(document) {
    if (!document?.name?.startsWith(documentPrefix)) return null;
    const data = document.fields || {};
    // Only explicitly public leagues are requested and displayed. Never fetch participant records.
    if (data.settings?.mapValue?.fields?.showLeague?.booleanValue !== true) return null;
    const id = document.name.slice(documentPrefix.length);
    if (!id || id.includes('/')) return null;
    const rawStatus = data.status?.integerValue;
    const parsedStatus = rawStatus === undefined ? -1 : Number(rawStatus);
    return {
      id,
      title: stringField(data, 'title') || '대회명 확인 중',
      division: stringField(data, 'division'),
      parkName: stringField(data, 'parkName'),
      host: stringField(data, 'host'),
      organizer: stringField(data, 'organizer'),
      startDate: stringField(data, 'startDate'),
      endDate: stringField(data, 'endDate'),
      status: Number.isInteger(parsedStatus) && parsedStatus >= 0 && parsedStatus <= 6 ? parsedStatus : -1
    };
  }
  function dateText(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.replaceAll('-', '.') : '';
  }
  function dateRange(league) {
    const start = dateText(league.startDate);
    const end = dateText(league.endDate);
    if (!start) return '일정 확인 중';
    return end && end !== start ? `${start} ~ ${end}` : start;
  }
  function row(league) {
    const item = element('li', 'll-item');
    const info = element('div', 'll-info');
    if (league.division) info.append(element('span', 'll-division', league.division));
    info.append(element('h3', 'll-name', league.title));
    const host = element('p', 'll-host');
    host.append(document.createTextNode(league.host ? `주최 ${league.host}` : '주최 정보 확인 중'));
    if (league.organizer && league.organizer !== league.host) {
      host.append(element('br'), document.createTextNode(`주관 ${league.organizer}`));
    }
    info.append(host);
    const location = element('div', 'll-location');
    location.append(element('p', 'll-dates', dateRange(league)), element('p', 'll-place', league.parkName || '장소 확인 중'));
    const badge = element('span', `ll-status ll-status-${league.status}`, statuses[league.status] || '상태 확인 중');
    const link = element('a', 'll-detail-link', '대회 보기');
    link.href = `https://league.playpark.app/progress/league?id=${encodeURIComponent(league.id)}`;
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-label', `${league.title} 대회 안내 (새 창에서 열림)`);
    const arrow = element('iconify-icon');
    arrow.setAttribute('icon', 'solar:arrow-right-up-linear');
    arrow.setAttribute('aria-hidden', 'true');
    link.append(arrow);
    item.append(info, location, badge, link);
    return item;
  }
  function notice(title, text, retry = false) {
    message.replaceChildren(element('h3', '', title), element('p', '', text));
    if (retry) {
      const button = element('button', '', '다시 불러오기');
      button.type = 'button';
      button.addEventListener('click', load);
      message.append(button);
    }
    message.hidden = false;
  }
  function render() {
    if (!loaded || loading) return;
    const query = filters.q.toLocaleLowerCase('ko-KR');
    const filtered = leagues.filter(league => {
      const haystack = [league.title, league.parkName, league.host, league.organizer, league.division].join(' ').toLocaleLowerCase('ko-KR');
      return (!query || haystack.includes(query)) && (!filters.status || String(league.status) === filters.status);
    });
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    page = Math.min(page, pages);
    count.textContent = filters.q || filters.status ? `검색 결과 ${filtered.length}건 · 전체 공개 대회 ${leagues.length}건` : `공개된 대회 ${leagues.length}건 · 최신 일정순`;
    items.replaceChildren(...filtered.slice((page - 1) * pageSize, page * pageSize).map(row));
    message.hidden = filtered.length > 0;
    if (!filtered.length) {
      if (!leagues.length) notice('공개된 대회가 아직 없습니다.', '새로운 대회가 공개되면 이곳에서 확인할 수 있습니다.');
      else notice('검색 조건에 맞는 대회가 없습니다.', '다른 검색어를 입력하거나 진행 상태를 변경해 주세요.');
    }
    pagination.hidden = pages <= 1;
    pageLabel.textContent = `${page} / ${pages}`;
    previous.disabled = page <= 1;
    next.disabled = page >= pages;
  }
  function syncFilters() {
    filters = { q: search.value.trim(), status: status.value };
    const url = new URL(location.href);
    if (filters.q) url.searchParams.set('q', filters.q); else url.searchParams.delete('q');
    if (filters.status) url.searchParams.set('status', filters.status); else url.searchParams.delete('status');
    history.replaceState(null, '', url);
    page = 1;
    render();
  }
  async function load() {
    if (loading) return;
    loading = true;
    loaded = false;
    refresh.disabled = true;
    region.setAttribute('aria-busy', 'true');
    count.textContent = '공개된 대회를 불러오고 있습니다.';
    items.replaceChildren();
    pagination.hidden = true;
    message.hidden = false;
    message.replaceChildren(element('span', 'll-spinner'), element('p', '', '대회 목록을 불러오고 있습니다.'));
    message.firstChild.setAttribute('aria-hidden', 'true');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST', credentials: 'omit', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ structuredQuery: {
          select: { fields: fields.map(fieldPath => ({ fieldPath })) },
          from: [{ collectionId: 'leagues' }],
          where: { fieldFilter: { field: { fieldPath: 'settings.showLeague' }, op: 'EQUAL', value: { booleanValue: true } } }
        } })
      });
      if (!response.ok) throw new Error('List request failed');
      const result = await response.json();
      if (!Array.isArray(result) || result.some(item => item.error)) throw new Error('Unexpected list response');
      leagues = result.filter(item => item.document).map(item => decode(item.document)).filter(Boolean);
      leagues.sort((a, b) => b.startDate.localeCompare(a.startDate) || a.title.localeCompare(b.title, 'ko'));
      loaded = true;
    } catch (_) {
      count.textContent = '대회 목록을 불러오지 못했습니다.';
      notice('잠시 후 다시 확인해 주세요.', '목록을 불러오는 데 문제가 생겼습니다. 연결 상태를 확인한 뒤 다시 시도해 주세요.', true);
    } finally {
      clearTimeout(timeout);
      loading = false;
      refresh.disabled = false;
      region.setAttribute('aria-busy', 'false');
      render();
    }
  }
  form.addEventListener('submit', event => { event.preventDefault(); syncFilters(); });
  status.addEventListener('change', syncFilters);
  form.addEventListener('reset', () => { setTimeout(syncFilters, 0); });
  refresh.addEventListener('click', load);
  previous.addEventListener('click', () => { page--; render(); document.getElementById('list-title').scrollIntoView({ block: 'start', behavior: 'auto' }); });
  next.addEventListener('click', () => { page++; render(); document.getElementById('list-title').scrollIntoView({ block: 'start', behavior: 'auto' }); });
  const params = new URLSearchParams(location.search);
  search.value = (params.get('q') || '').slice(0, 100);
  status.value = /^[0-6]$/.test(params.get('status') || '') ? params.get('status') : '';
  filters = { q: search.value.trim(), status: status.value };
  load();
})();
