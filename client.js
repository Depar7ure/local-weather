/**
 * Desktop Client half of local-weather.
 *
 * It adds a "Weather / 天气" row to the DSH Desktop left sidebar and a main
 * panel that reads and updates the existing local-weather state through the
 * same-origin routes exposed by ./desktop.js. No core weather logic lives here.
 */
window.__ModuleLoader__.load({
  id: 'local-weather',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const PANEL_ID = 'local-weather';
    const NS = 'localWeather';
    const API = '/api/local-weather';
    const STYLE_ID = 'local-weather/client.js:desktop';

    // ---------------------------------------------------------------------
    // Locale dictionaries (same key set in both languages)
    // ---------------------------------------------------------------------
    const zh = {
      nav: '天气',
      apiLang: 'zh',
      title: '随身天气',
      subtitle: '实时天气与未来三天预报',
      refresh: '刷新',
      refreshing: '刷新中',
      sourceLabel: '数据源',
      providerOpenMeteo: 'Open-Meteo',
      providerQWeather: '和风天气',
      searchPlaceholder: '搜索城市，例如：北京、上海',
      searchAria: '搜索城市',
      search: '搜索',
      searching: '搜索中',
      searchResultsFound: '找到匹配城市：',
      quickLabel: '常用城市',
      select: '选择',
      selecting: '查询中',
      searchResultsLabel: '城市搜索结果',
      searchErrorTitle: '城市搜索暂时不可用',
      searchErrorNetwork: '当前网络无法连接 Open-Meteo 的地理编码服务。可以直接点选上方常用城市，或展开“用经纬度查询”。',
      searchErrorGeneric: '搜索城市时出现错误，请稍后重试。',
      noResults: '没有找到匹配的城市，换一个名称试试。',
      retry: '重试',
      coordinatesOpen: '用经纬度查询',
      latitude: '纬度',
      longitude: '经度',
      latitudePlaceholder: '例如 39.92',
      longitudePlaceholder: '例如 116.41',
      coordSubmit: '查询这个位置',
      coordError: '请输入有效的经纬度：纬度 -90 到 90，经度 -180 到 180。',
      emptyTitle: '选择一个城市，查看此刻的天气',
      emptyBody: '搜索城市名，或点选上方的常用城市。也可以展开“用经纬度查询”直接输入坐标。',
      loadingWeather: '正在获取天气…',
      weatherErrorTitle: '天气暂时没有加载成功',
      weatherErrorNetwork: '无法连接天气服务。请检查网络后重试，或稍后再试。',
      weatherErrorLocation: '请重新选择一个城市。',
      weatherErrorGeneric: '天气服务返回了一个错误，请稍后重试。',
      stateErrorTitle: '无法读取天气插件状态',
      stateErrorBody: '桌面端适配层可能尚未加载完成，请重试。',
      serverUnreachable: '无法连接天气插件的本地服务，请确认 local-weather 已启用后重试。',
      weatherLoaded: '天气已更新：',
      updatedAt: '更新于',
      observedAt: '观测时间',
      feelsLike: '体感',
      humidity: '湿度',
      wind: '风',
      gust: '阵风',
      precip: '降水',
      pressure: '气压',
      visibility: '能见度',
      uvIndex: '紫外线',
      cloudCover: '云量',
      currentDetails: '当前详情',
      forecastTitle: '未来三天',
      forecastSub: '每日最高 / 最低气温与降水概率',
      today: '今天',
      tomorrow: '明天',
      precipChance: '降水概率',
      dataFrom: '数据来源',
      unknown: '—',
    };

    const en = {
      nav: 'Weather',
      apiLang: 'en',
      title: 'Pocket weather',
      subtitle: 'Current conditions and a three-day forecast',
      refresh: 'Refresh',
      refreshing: 'Refreshing',
      sourceLabel: 'Source',
      providerOpenMeteo: 'Open-Meteo',
      providerQWeather: 'QWeather',
      searchPlaceholder: 'Search for a city, e.g. Beijing',
      searchAria: 'Search city',
      search: 'Search',
      searching: 'Searching',
      searchResultsFound: 'Matching cities found:',
      quickLabel: 'Quick cities',
      select: 'View',
      selecting: 'Loading',
      searchResultsLabel: 'City search results',
      searchErrorTitle: 'City search is unavailable',
      searchErrorNetwork: 'This network cannot reach Open-Meteo’s geocoding service. Pick a quick city above, or open “Search by coordinates”.',
      searchErrorGeneric: 'Something went wrong while searching for a city. Try again later.',
      noResults: 'No matching city was found. Try another name.',
      retry: 'Retry',
      coordinatesOpen: 'Search by coordinates',
      latitude: 'Latitude',
      longitude: 'Longitude',
      latitudePlaceholder: 'e.g. 39.92',
      longitudePlaceholder: 'e.g. 116.41',
      coordSubmit: 'View this location',
      coordError: 'Enter a valid latitude (-90 to 90) and longitude (-180 to 180).',
      emptyTitle: 'Pick a city to see the weather right now',
      emptyBody: 'Search for a city by name, or choose a quick city above. You can also open “Search by coordinates” to enter a precise location.',
      loadingWeather: 'Fetching the weather…',
      weatherErrorTitle: 'The weather could not be loaded',
      weatherErrorNetwork: 'The weather service could not be reached. Check the connection and try again.',
      weatherErrorLocation: 'Please choose a city again.',
      weatherErrorGeneric: 'The weather service returned an error. Please try again.',
      stateErrorTitle: 'Could not read the weather plugin state',
      stateErrorBody: 'The desktop adapter may still be loading. Please retry.',
      serverUnreachable: 'Could not reach the local weather service. Check that local-weather is enabled and try again.',
      weatherLoaded: 'Weather updated:',
      updatedAt: 'Updated',
      observedAt: 'Observed',
      feelsLike: 'Feels like',
      humidity: 'Humidity',
      wind: 'Wind',
      gust: 'Wind gusts',
      precip: 'Precipitation',
      pressure: 'Pressure',
      visibility: 'Visibility',
      uvIndex: 'UV index',
      cloudCover: 'Cloud cover',
      currentDetails: 'Current conditions',
      forecastTitle: 'Three-day forecast',
      forecastSub: 'Daily high / low and chance of precipitation',
      today: 'Today',
      tomorrow: 'Tomorrow',
      precipChance: 'Precipitation',
      dataFrom: 'Data source',
      unknown: '—',
    };

    // ---------------------------------------------------------------------
    // Small display helpers
    // ---------------------------------------------------------------------
    const WEEKDAYS = {
      zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
      en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    };
    const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const COMPASS_ZH = {
      n: '北', nne: '北东北', ne: '东北', ene: '东东北',
      e: '东', ese: '东东南', se: '东南', sse: '南东南',
      s: '南', ssw: '南西南', sw: '西南', wsw: '西西南',
      w: '西', wnw: '西西北', nw: '西北', nnw: '北西北',
      vrb: '不定', none: '无',
    };
    const QUICK_CITIES = [
      { id: 'beijing', zh: '北京', en: 'Beijing', region: '北京市', regionEn: 'Beijing', latitude: 39.9042, longitude: 116.4074 },
      { id: 'shanghai', zh: '上海', en: 'Shanghai', region: '上海市', regionEn: 'Shanghai', latitude: 31.2304, longitude: 121.4737 },
      { id: 'guangzhou', zh: '广州', en: 'Guangzhou', region: '广东省', regionEn: 'Guangdong', latitude: 23.1291, longitude: 113.2644 },
      { id: 'shenzhen', zh: '深圳', en: 'Shenzhen', region: '广东省', regionEn: 'Guangdong', latitude: 22.5431, longitude: 114.0579 },
      { id: 'chengdu', zh: '成都', en: 'Chengdu', region: '四川省', regionEn: 'Sichuan', latitude: 30.5728, longitude: 104.0668 },
      { id: 'hangzhou', zh: '杭州', en: 'Hangzhou', region: '浙江省', regionEn: 'Zhejiang', latitude: 30.2741, longitude: 120.1551 },
      { id: 'wuhan', zh: '武汉', en: 'Wuhan', region: '湖北省', regionEn: 'Hubei', latitude: 30.5928, longitude: 114.3055 },
      { id: 'xian', zh: '西安', en: 'Xi’an', region: '陕西省', regionEn: 'Shaanxi', latitude: 34.3416, longitude: 108.9398 },
    ];

    function numeric(value) {
      if (value === null || value === undefined || value === '') return null;
      const raw = value && typeof value === 'object' ? value.value : value;
      if (raw === null || raw === undefined || raw === '') return null;
      const number = Number(raw);
      return Number.isFinite(number) ? number : null;
    }

    function unitOf(value, fallback = '') {
      return value && typeof value === 'object' && typeof value.unit === 'string' && value.unit
        ? value.unit
        : fallback;
    }

    function providerName(provider, t) {
      if (provider === 'qweather') return t('providerQWeather');
      if (provider === 'open-meteo') return t('providerOpenMeteo');
      return provider ? String(provider) : t('unknown');
    }

    function compassLabel(compass, language) {
      const raw = String(compass || '').trim();
      if (!raw) return '';
      if (language === 'en') return raw.toUpperCase();
      return COMPASS_ZH[raw.toLowerCase()] || raw;
    }

    function regionLabel(place, includeCountry = true) {
      if (!place) return '';
      const name = String(place.name || '').trim();
      const seen = new Set();
      const parts = [];
      for (const value of [place.admin2, place.admin1, includeCountry ? place.country : '']) {
        const text = String(value || '').trim();
        if (text && text !== name && !seen.has(text)) {
          seen.add(text);
          parts.push(text);
        }
      }
      return parts.join(' · ');
    }

    function placeDisplayName(place) {
      const raw = String((place && place.name) || '').trim();
      if (raw && /^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(raw)) {
        return raw.replace(/\s*,\s*/, ', ');
      }
      if (raw) return raw;
      const latitude = Number(place && place.latitude);
      const longitude = Number(place && place.longitude);
      if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
        return `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`;
      }
      return '';
    }

    function readableTime(value) {
      if (!value) return '';
      return String(value).replace('T', ' ').replace(/([+-]\d{2}:\d{2}|Z)$/, '').slice(0, 16);
    }

    function clockText(date, language) {
      try {
        return date.toLocaleTimeString(language === 'en' ? 'en-US' : 'zh-CN', {
          hour: '2-digit', minute: '2-digit', hour12: false,
        });
      } catch {
        return '';
      }
    }

    function parseDateParts(value) {
      const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
      if (!match) return null;
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      if (!year || !month || !day) return null;
      return { year, month, day };
    }

    function dateLabel(value, language) {
      const parts = parseDateParts(value);
      if (!parts) return value || '';
      if (language === 'en') return `${MONTHS_EN[parts.month - 1] || ''} ${parts.day}`;
      return `${parts.month}月${parts.day}日`;
    }

    function weekdayLabel(value) {
      const parts = parseDateParts(value);
      if (!parts) return '';
      const date = new Date(parts.year, parts.month - 1, parts.day);
      const day = date.getDay();
      return Number.isFinite(day) ? day : null;
    }

    function weatherKind(condition) {
      const text = String(condition || '').toLowerCase();
      if (!text) return 'partly';
      if (/雷|thunder|hail|冰雹/.test(text)) return 'storm';
      if (/雪|snow|sleet|雪粒/.test(text)) return 'snow';
      if (/雨|rain|drizzle|shower/.test(text)) return 'rain';
      if (/雾|fog|rime|霾|haze|mist/.test(text)) return 'fog';
      if (/阴|overcast/.test(text)) return 'overcast';
      if (/大部晴朗|mainly clear/.test(text)) return 'partly';
      if (/晴|clear|sun/.test(text)) return 'clear';
      if (/云|cloud/.test(text)) return 'partly';
      return 'partly';
    }

    function placeFromCity(city, language) {
      return {
        name: language === 'en' ? city.en : city.zh,
        latitude: city.latitude,
        longitude: city.longitude,
        admin1: language === 'en' ? city.regionEn : city.region,
        country: language === 'en' ? 'China' : '中国',
        timezone: 'Asia/Shanghai',
      };
    }

    function cityMatchesLocation(location, city) {
      if (!location) return false;
      const name = String(location.name || '').trim().toLowerCase();
      // A coordinate lookup is its own selected location even when it happens
      // to fall close to a preset city: do not highlight a city the user did
      // not choose.
      if (name !== city.zh.toLowerCase() && name !== city.en.toLowerCase()) return false;
      const latitude = Number(location.latitude);
      const longitude = Number(location.longitude);
      return Number.isFinite(latitude) && Number.isFinite(longitude)
        && Math.abs(latitude - city.latitude) < 0.02
        && Math.abs(longitude - city.longitude) < 0.02;
    }

    function describeSearchError(error, t) {
      if (!error) return { title: t('searchErrorTitle'), text: t('searchErrorGeneric') };
      if (error.code === 'network' || error.code === 'timeout') {
        return { title: t('searchErrorTitle'), text: t('searchErrorNetwork') };
      }
      if (!error.code || error.status === 401 || error.status === 403) {
        return { title: t('searchErrorTitle'), text: t('serverUnreachable') };
      }
      return { title: t('searchErrorTitle'), text: `${t('searchErrorGeneric')} ${error.message || ''}`.trim() };
    }

    function weatherErrorText(error, t) {
      if (!error) return t('weatherErrorGeneric');
      if (error.code === 'network' || error.code === 'timeout') return t('weatherErrorNetwork');
      if (error.code === 'location') return t('weatherErrorLocation');
      if (!error.code || error.status === 401 || error.status === 403) return t('serverUnreachable');
      return error.message || t('weatherErrorGeneric');
    }

    function chooseErrorText(error, t) {
      if (!error) return t('serverUnreachable');
      if (!error.code || error.status === 401 || error.status === 403) return t('serverUnreachable');
      return error.message || t('serverUnreachable');
    }

    async function requestJson(path, options = {}) {
      const method = options.method || 'GET';
      const body = options.body === undefined ? undefined : JSON.stringify(options.body);
      const response = await fetch(API + path, {
        method,
        body,
        signal: options.signal,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
      });
      let data = null;
      try { data = await response.json(); } catch {}
      if (!response.ok || !data || data.ok !== true) {
        const error = new Error((data && data.error && data.error.message) || `HTTP ${response.status}`);
        error.code = (data && data.error && data.error.code) || 'http';
        error.status = response.status;
        throw error;
      }
      return data;
    }

    // ---------------------------------------------------------------------
    // Icons and weather artwork
    // ---------------------------------------------------------------------
    function Glyph({ name, size = 16 }) {
      const common = {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false',
        style: { display: 'block', flex: 'none' },
      };
      if (name === 'search') {
        return h('svg', common, h('circle', { cx: 11, cy: 11, r: 6.5 }), h('path', { d: 'm16 16 4.3 4.3' }));
      }
      if (name === 'refresh') {
        return h('svg', common,
          h('path', { d: 'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8' }),
          h('path', { d: 'M21 3v5h-5' }));
      }
      if (name === 'alert') {
        return h('svg', common,
          h('circle', { cx: 12, cy: 12, r: 9 }),
          h('path', { d: 'M12 7.4v5.5' }),
          h('path', { d: 'M12 16.3v.1' }));
      }
      if (name === 'pin') {
        return h('svg', common,
          h('path', { d: 'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z' }),
          h('circle', { cx: 12, cy: 10, r: 2.6 }));
      }
      if (name === 'drop') {
        return h('svg', common, h('path', { d: 'M12 3.3c3.4 4.1 5.5 6.9 5.5 9.6a5.5 5.5 0 0 1-11 0c0-2.7 2.1-5.5 5.5-9.6Z' }));
      }
      if (name === 'wind') {
        return h('svg', common,
          h('path', { d: 'M12.8 19.6A2 2 0 1 0 14 16H2' }),
          h('path', { d: 'M17.5 8a2.5 2.5 0 1 1 2 4H2' }),
          h('path', { d: 'M9.8 4.4A2 2 0 1 1 11 8H2' }));
      }
      if (name === 'chevron') {
        return h('svg', common, h('path', { d: 'm9 6 6 6-6 6' }));
      }
      return h('svg', common, h('circle', { cx: 12, cy: 12, r: 8 }));
    }

    const CLOUD_PATH = 'M16 48 C8 48 3 42.5 3 35.5 C3 29.5 7.5 24.5 13.5 24 C15.5 15 23.5 8.5 32.5 8.5 C41.5 8.5 49 15.5 51 24.5 C57.5 25.5 61 30.5 61 36.5 C61 43 56.5 48 50 48 Z';
    const SUN_FILL = 'var(--dsw-alias-state-warn-primary)';

    function cloudPath(key) {
      return h('path', {
        key,
        d: CLOUD_PATH,
        stroke: 'currentColor',
        strokeWidth: 2.5,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        fill: 'currentColor',
        fillOpacity: 0.12,
      });
    }

    function sunShape(cx, cy, radius) {
      const children = [
        h('circle', { key: 'sun-disc', cx, cy, r: radius, fill: SUN_FILL }),
      ];
      for (let index = 0; index < 8; index += 1) {
        const angle = (index * Math.PI) / 4;
        const from = radius + 4;
        const to = radius + 8;
        children.push(h('line', {
          key: `sun-ray-${index}`,
          x1: cx + Math.cos(angle) * from,
          y1: cy + Math.sin(angle) * from,
          x2: cx + Math.cos(angle) * to,
          y2: cy + Math.sin(angle) * to,
          stroke: SUN_FILL,
          strokeWidth: 2.4,
          strokeLinecap: 'round',
        }));
      }
      return h('g', { key: 'sun' }, children);
    }

    function WeatherArt({ kind = 'partly', size = 64 }) {
      const parts = [];
      if (kind === 'clear') {
        parts.push(sunShape(32, 32, 11.5));
      } else if (kind === 'partly') {
        parts.push(sunShape(43, 19, 8));
        parts.push(h('g', { key: 'cloud', transform: 'translate(-1 8) scale(0.95)' }, cloudPath('shape')));
      } else if (kind === 'overcast') {
        parts.push(h('g', { key: 'cloud-back', transform: 'translate(16 -1) scale(0.6)', opacity: 0.55 }, cloudPath('shape')));
        parts.push(h('g', { key: 'cloud-front', transform: 'translate(-3 7) scale(0.92)' }, cloudPath('shape')));
      } else if (kind === 'rain') {
        parts.push(cloudPath('shape'));
        [22, 32, 42].forEach((x, index) => {
          parts.push(h('line', {
            key: `rain-${index}`,
            x1: x, y1: 52, x2: x - 2.2, y2: 58.5,
            stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round',
          }));
        });
      } else if (kind === 'snow') {
        parts.push(cloudPath('shape'));
        [19, 31.5, 44].forEach((x, index) => {
          parts.push(h('circle', {
            key: `snow-${index}`,
            cx: x, cy: index === 1 ? 57 : 54.5, r: 2.1,
            fill: 'currentColor',
          }));
        });
      } else if (kind === 'fog') {
        parts.push(h('g', { key: 'cloud', transform: 'translate(0 -6)' }, cloudPath('shape')));
        [[12, 52], [18, 46], [24, 40]].forEach(([from, to], index) => {
          parts.push(h('line', {
            key: `fog-${index}`,
            x1: from, y1: 50 + index * 5, x2: to, y2: 50 + index * 5,
            stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', opacity: 0.72,
          }));
        });
      } else if (kind === 'storm') {
        parts.push(h('g', { key: 'cloud', transform: 'translate(0 -5)' }, cloudPath('shape')));
        parts.push(h('path', {
          key: 'bolt',
          d: 'M35 44 L25 55 H32 L29 62 L43 50 H36 L39 44 Z',
          fill: SUN_FILL,
        }));
      } else {
        parts.push(cloudPath('shape'));
      }
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 64 64',
        fill: 'none',
        'aria-hidden': true,
        focusable: 'false',
        style: { display: 'block', flex: 'none' },
      }, parts);
    }

    function SidebarWeatherIcon({ size = 16 }) {
      return h(WeatherArt, { kind: 'partly', size });
    }

    // ---------------------------------------------------------------------
    // Status panels
    // ---------------------------------------------------------------------
    function WeatherSkeleton() {
      return h('div', { className: 'lw-loading', 'aria-hidden': 'true' },
        h('div', { className: 'lw-skeleton lw-skeletonHero', 'aria-hidden': 'true' }),
        h('div', { className: 'lw-skeletonRow', 'aria-hidden': 'true' },
          Array.from({ length: 6 }, (_, index) => h('div', { key: index, className: 'lw-skeleton lw-skeletonTile' }))),
        h('div', { className: 'lw-skeletonRow lw-skeletonRowDays', 'aria-hidden': 'true' },
          Array.from({ length: 3 }, (_, index) => h('div', { key: index, className: 'lw-skeleton lw-skeletonDay' }))));
    }

    function EmptyState({ t }) {
      return h('section', { className: 'lw-empty' },
        h('div', { className: 'lw-emptyArt', 'aria-hidden': 'true' }, h(WeatherArt, { kind: 'partly', size: 138 })),
        h('h2', { className: 'lw-emptyTitle' }, t('emptyTitle')),
        h('p', { className: 'lw-emptyText' }, t('emptyBody')));
    }

    function WeatherErrorState({ t, error, onRetry }) {
      return h('section', { className: 'lw-errorState', role: 'alert' },
        h('div', { className: 'lw-errorIcon', 'aria-hidden': 'true' }, h(Glyph, { name: 'alert', size: 25 })),
        h('h2', { className: 'lw-errorTitle' }, t('weatherErrorTitle')),
        h('p', { className: 'lw-errorText' }, weatherErrorText(error, t)),
        h('button', { type: 'button', className: 'lw-button', onClick: onRetry },
          h('span', { className: 'lw-buttonIcon' }, h(Glyph, { name: 'refresh', size: 15 })),
          t('retry')));
    }

    // ---------------------------------------------------------------------
    // Weather content
    // ---------------------------------------------------------------------
    function Hero({ weather, language, t, updatedAt }) {
      const current = weather.current || {};
      const place = weather.place || {};
      const condition = current.condition || '';
      const temperature = numeric(current.temperature);
      const feels = numeric(current.apparentTemperature);
      const observed = readableTime(current.time);
      const updated = updatedAt ? clockText(updatedAt, language) : '';
      const region = regionLabel(place);
      return h('section', { className: 'lw-hero', 'aria-label': t('currentDetails') },
        h('div', { className: 'lw-heroInfo' },
          h('div', { className: 'lw-placeRow' },
            h('span', { className: 'lw-placeIcon', 'aria-hidden': 'true' }, h(Glyph, { name: 'pin', size: 16 })),
            h('h2', { className: 'lw-placeName' }, placeDisplayName(place) || t('unknown')),
            region ? h('span', { className: 'lw-placeRegion' }, region) : null),
          h('div', { className: 'lw-tempRow' },
            h('span', { className: 'lw-tempValue' }, temperature === null ? t('unknown') : temperature.toFixed(1)),
            h('span', { className: 'lw-tempUnit' }, unitOf(current.temperature, '°C'))),
          h('div', { className: 'lw-conditionRow' },
            h('span', { className: 'lw-condition' }, condition || t('unknown')),
            feels === null ? null : h('span', { className: 'lw-feels' },
              `${t('feelsLike')} ${feels.toFixed(1)}${unitOf(current.apparentTemperature, '°C')}`)),
          h('div', { className: 'lw-heroMeta' },
            observed ? h('span', null, `${t('observedAt')} ${observed}`) : null,
            updated ? h('span', null, `${t('updatedAt')} ${updated}`) : null)),
        h('div', { className: 'lw-heroArt', 'aria-hidden': 'true' },
          h(WeatherArt, { kind: weatherKind(condition), size: 172 })));
    }

    function buildMetrics(weather, language, t) {
      const current = weather.current || {};
      const list = [];
      const feels = numeric(current.apparentTemperature);
      if (feels !== null) {
        list.push({ key: 'feels', label: t('feelsLike'), value: feels.toFixed(1), unit: unitOf(current.apparentTemperature, '°C') });
      }
      const humidity = numeric(current.humidity);
      if (humidity !== null) {
        list.push({ key: 'humidity', label: t('humidity'), value: String(Math.round(humidity)), unit: '%' });
      }
      const wind = numeric(current.windSpeed);
      if (wind !== null) {
        const direction = compassLabel(current.windCompass, language)
          || (numeric(current.windDegree) !== null ? `${Math.round(Number(current.windDegree))}°` : '');
        list.push({
          key: 'wind',
          label: direction ? `${t('wind')} · ${direction}` : t('wind'),
          value: wind.toFixed(1),
          unit: unitOf(current.windSpeed, 'm/s'),
        });
      }
      const gust = numeric(current.windGust);
      if (gust !== null) {
        list.push({ key: 'gust', label: t('gust'), value: gust.toFixed(1), unit: unitOf(current.windGust, 'm/s') });
      }
      const precipitation = numeric(current.precipitation);
      if (precipitation !== null) {
        list.push({ key: 'precip', label: t('precip'), value: precipitation.toFixed(1), unit: unitOf(current.precipitation, 'mm') });
      }
      const pressure = numeric(current.pressure);
      if (pressure !== null) {
        list.push({ key: 'pressure', label: t('pressure'), value: pressure.toFixed(1), unit: unitOf(current.pressure, 'hPa') });
      }
      const visibility = numeric(current.visibility);
      if (visibility !== null) {
        const unit = unitOf(current.visibility, 'm');
        if (unit === 'm' && visibility >= 1000) {
          list.push({ key: 'visibility', label: t('visibility'), value: (visibility / 1000).toFixed(1), unit: 'km' });
        } else {
          list.push({ key: 'visibility', label: t('visibility'), value: visibility.toFixed(1), unit });
        }
      }
      const uvIndex = numeric(current.uvIndex);
      if (uvIndex !== null) {
        list.push({ key: 'uv', label: t('uvIndex'), value: String(Math.round(uvIndex * 10) / 10), unit: '' });
      }
      const cloudCover = numeric(current.cloudCover);
      if (cloudCover !== null) {
        list.push({ key: 'cloud', label: t('cloudCover'), value: String(Math.round(cloudCover)), unit: '%' });
      }
      return list;
    }

    function Details({ weather, language, t }) {
      const metrics = buildMetrics(weather, language, t);
      if (!metrics.length) return null;
      return h('section', { className: 'lw-panel', 'aria-label': t('currentDetails') },
        h('h3', { className: 'lw-sectionTitle' }, t('currentDetails')),
        h('div', { className: 'lw-metrics' }, metrics.map((metric) => h('div', { key: metric.key, className: 'lw-metric' },
          h('div', { className: 'lw-metricLabel', title: metric.label }, metric.label),
          h('div', { className: 'lw-metricValueRow' },
            h('span', { className: 'lw-metricValue' }, metric.value),
            metric.unit ? h('span', { className: 'lw-metricUnit' }, metric.unit) : null)))));
    }

    function ForecastDay({ day, index, language, t }) {
      const condition = day.condition || '';
      const night = day.conditionNight ? ` / ${day.conditionNight}` : '';
      const max = numeric(day.tempMax);
      const min = numeric(day.tempMin);
      const pop = numeric(day.precipitationProbability);
      const popPct = pop === null ? null : Math.max(0, Math.min(100, pop));
      const wind = numeric(day.windSpeedMax);
      const windUnit = unitOf(day.windSpeedMax, 'm/s');
      const windDirection = compassLabel(day.windCompass, language)
        || (numeric(day.windDegree) !== null ? `${Math.round(Number(day.windDegree))}°` : '');
      const weekdayIndex = weekdayLabel(day.date);
      const weekday = weekdayIndex === null ? '' : WEEKDAYS[language][weekdayIndex];
      const title = index === 0 ? t('today') : index === 1 ? t('tomorrow') : (weekday || dateLabel(day.date, language));
      return h('article', { className: index === 0 ? 'lw-day lw-dayToday' : 'lw-day' },
        h('div', { className: 'lw-dayHead' },
          h('div', null,
            h('div', { className: 'lw-dayName' }, title),
            h('div', { className: 'lw-dayDate' }, dateLabel(day.date, language))),
          h('span', { className: 'lw-dayArt', 'aria-hidden': 'true' }, h(WeatherArt, { kind: weatherKind(condition), size: 54 }))),
        h('div', { className: 'lw-dayCond' }, `${condition || t('unknown')}${night}`),
        h('div', { className: 'lw-dayTemps' },
          h('span', { className: 'lw-dayMax' }, max === null ? t('unknown') : `${max.toFixed(1)}${unitOf(day.tempMax, '°C')}`),
          h('span', { className: 'lw-dayMin' }, min === null ? '' : `${min.toFixed(1)}${unitOf(day.tempMin, '°C')}`)),
        h('div', { className: 'lw-dayPrecip' },
          h('div', { className: 'lw-dayPrecipTop' },
            h('span', { className: 'lw-dayPrecipLabel' },
              h('span', { 'aria-hidden': 'true' }, h(Glyph, { name: 'drop', size: 13 })),
              t('precipChance')),
            h('span', { className: 'lw-dayPop' }, popPct === null ? t('unknown') : `${Math.round(popPct)}%`)),
          popPct === null ? null : h('div', { className: 'lw-bar', 'aria-hidden': 'true' },
            h('span', { style: { width: `${popPct}%` } }))),
        wind === null ? null : h('div', { className: 'lw-dayWind' },
          h('span', { 'aria-hidden': 'true' }, h(Glyph, { name: 'wind', size: 13 })),
          `${directionPrefix(windDirection, t)}${wind.toFixed(1)} ${windUnit}`));
    }

    function directionPrefix(direction, t) {
      if (!direction) return `${t('wind')} `;
      return `${t('wind')} ${direction} `;
    }

    function Forecast({ weather, language, t }) {
      const days = Array.isArray(weather.daily) ? weather.daily.slice(0, 7) : [];
      if (!days.length) return null;
      return h('section', { className: 'lw-forecast', 'aria-label': t('forecastTitle') },
        h('div', { className: 'lw-sectionHead' },
          h('h3', { className: 'lw-sectionTitle' }, t('forecastTitle')),
          h('span', { className: 'lw-sectionHint' }, t('forecastSub'))),
        h('div', { className: 'lw-days' },
          days.map((day, index) => h(ForecastDay, { key: day.date || index, day, index, language, t }))));
    }

    // ---------------------------------------------------------------------
    // Main page
    // ---------------------------------------------------------------------
    function WeatherPage({ t }) {
      const language = t('apiLang') === 'en' ? 'en' : 'zh';
      const [state, setState] = useState(null);
      const [stateStatus, setStateStatus] = useState('loading');
      const [stateError, setStateError] = useState(null);
      const [stateTick, setStateTick] = useState(0);
      const [weather, setWeather] = useState(null);
      const [weatherStatus, setWeatherStatus] = useState('idle');
      const [weatherError, setWeatherError] = useState(null);
      const [refreshTick, setRefreshTick] = useState(0);
      const [updatedAt, setUpdatedAt] = useState(null);
      const [query, setQuery] = useState('');
      const [searchStatus, setSearchStatus] = useState('idle');
      const [searchResults, setSearchResults] = useState([]);
      const [searchError, setSearchError] = useState(null);
      const [selecting, setSelecting] = useState(null);
      const [selectError, setSelectError] = useState(null);
      const [coordsOpen, setCoordsOpen] = useState(false);
      const [latitude, setLatitude] = useState('');
      const [longitude, setLongitude] = useState('');
      const [coordError, setCoordError] = useState(null);
      const searchController = useRef(null);
      const searchSeq = useRef(0);
      const searchInput = useRef(null);

      useEffect(() => {
        let cancelled = false;
        setStateStatus('loading');
        setStateError(null);
        requestJson('/state').then((data) => {
          if (cancelled) return;
          setState(data.state);
          setStateStatus('ready');
        }).catch((error) => {
          if (cancelled) return;
          setStateError(error);
          setStateStatus('error');
        });
        return () => { cancelled = true; };
      }, [stateTick]);

      useEffect(() => {
        if (!state) return undefined;
        if (!state.location) {
          setWeather(null);
          setWeatherStatus('idle');
          setWeatherError(null);
          setUpdatedAt(null);
          return undefined;
        }
        const controller = new AbortController();
        setWeather(null);
        setWeatherStatus('loading');
        setWeatherError(null);
        requestJson(`/weather?days=3&language=${language}`, { signal: controller.signal }).then((data) => {
          if (controller.signal.aborted) return;
          setWeather(data.weather);
          setUpdatedAt(new Date());
          setWeatherStatus('success');
        }).catch((error) => {
          if (controller.signal.aborted || (error && error.name === 'AbortError')) return;
          setWeatherError(error);
          setWeatherStatus('error');
        });
        return () => controller.abort();
      }, [state, language, refreshTick]);

      useEffect(() => () => {
        if (searchController.current) searchController.current.abort();
      }, []);

      function resetSearch() {
        if (searchController.current) searchController.current.abort();
        searchSeq.current += 1;
        setSearchStatus('idle');
        setSearchResults([]);
        setSearchError(null);
      }

      function handleQueryChange(event) {
        const value = event.target.value;
        setQuery(value);
        if (searchStatus !== 'idle' || searchResults.length) resetSearch();
      }

      function handleSearch(event) {
        event.preventDefault();
        const text = query.trim();
        if (!text || searchStatus === 'loading') return;
        if (searchController.current) searchController.current.abort();
        const controller = new AbortController();
        searchController.current = controller;
        const seq = searchSeq.current + 1;
        searchSeq.current = seq;
        setSearchStatus('loading');
        setSearchError(null);
        setSearchResults([]);
        setSelectError(null);
        requestJson(`/search?q=${encodeURIComponent(text)}&language=${language}`, { signal: controller.signal }).then((data) => {
          if (seq !== searchSeq.current) return;
          setSearchResults(Array.isArray(data.places) ? data.places : []);
          setSearchStatus('success');
        }).catch((error) => {
          if (seq !== searchSeq.current || (error && error.name === 'AbortError')) return;
          setSearchError(error);
          setSearchStatus('error');
        });
      }

      async function choosePlace(place, key) {
        if (selecting) return;
        setSelecting(key);
        setSelectError(null);
        setCoordError(null);
        try {
          const data = await requestJson('/location', { method: 'POST', body: { place } });
          resetSearch();
          setQuery('');
          // Keep the first render after choosing a place internally consistent:
          // the new location is selected while the old city's weather is gone.
          setWeather(null);
          setWeatherStatus('loading');
          setWeatherError(null);
          setUpdatedAt(null);
          setState(data.state);
          setStateStatus('ready');
          setCoordsOpen(false);
          setSelecting(null);
          if (!key.startsWith('city-')) {
            // The search-result row or the coordinate form may disappear after
            // a successful pick; park focus on the persistent search field.
            try {
              if (searchInput.current) searchInput.current.focus({ preventScroll: true });
            } catch {}
          }
        } catch (error) {
          setSelecting(null);
          setSelectError(error);
        }
      }

      function handleCoordinates(event) {
        event.preventDefault();
        if (busy) return;
        const latText = latitude.trim();
        const lonText = longitude.trim();
        const latValue = Number(latText);
        const lonValue = Number(lonText);
        if (!latText || !lonText || !Number.isFinite(latValue) || !Number.isFinite(lonValue)
          || latValue < -90 || latValue > 90 || lonValue < -180 || lonValue > 180) {
          setCoordError(t('coordError'));
          return;
        }
        setCoordError(null);
        void choosePlace({ latitude: latValue, longitude: lonValue }, 'coordinates');
      }

      const location = state ? state.location : null;
      const busy = selecting !== null;
      const loadingLocationWeather = Boolean(location) && weatherStatus === 'loading';
      const searchNotice = searchStatus === 'error' ? describeSearchError(searchError, t) : null;

      let announcement = '';
      if (stateStatus === 'loading' && !state) {
        announcement = t('loadingWeather');
      } else if (selecting) {
        announcement = t('selecting');
      } else if (location && (weatherStatus === 'loading' || weatherStatus === 'idle')) {
        announcement = t('loadingWeather');
      } else if (location && weatherStatus === 'success' && weather) {
        const currentWeather = weather.current || {};
        const temperature = numeric(currentWeather.temperature);
        const temperatureText = temperature === null
          ? ''
          : `${temperature.toFixed(1)}${unitOf(currentWeather.temperature, '°C')}`;
        announcement = `${t('weatherLoaded')} ${placeDisplayName(weather.place || location)}，${temperatureText}，${currentWeather.condition || ''}`.trim();
      }
      if (searchStatus === 'loading') {
        announcement = `${announcement} ${t('searching')}`.trim();
      } else if (searchStatus === 'success' && searchResults.length > 0) {
        announcement = `${announcement} ${t('searchResultsFound')} ${searchResults.length}`.trim();
      }

      const cityBar = h('section', { className: 'lw-citybar', 'aria-label': t('searchAria') },
        h('form', { className: 'lw-searchRow', role: 'search', onSubmit: handleSearch },
          h('label', { className: 'lw-searchField' },
            h(Glyph, { name: 'search', size: 16 }),
            h('input', {
              type: 'text',
              inputMode: 'search',
              enterKeyHint: 'search',
              ref: searchInput,
              value: query,
              onChange: handleQueryChange,
              placeholder: t('searchPlaceholder'),
              'aria-label': t('searchAria'),
              autoComplete: 'off',
              spellCheck: false,
              maxLength: 80,
            })),
          h('button', {
            type: 'submit',
            className: 'lw-button lw-buttonPrimary',
            disabled: !query.trim(),
            'aria-disabled': searchStatus === 'loading' ? 'true' : undefined,
          },
          searchStatus === 'loading' ? h('span', { className: 'lw-spinner', 'aria-hidden': 'true' }) : null,
          searchStatus === 'loading' ? t('searching') : t('search'))),
        h('div', { className: 'lw-quickRow', role: 'group', 'aria-label': t('quickLabel') },
          h('span', { className: 'lw-quickLabel' }, t('quickLabel')),
          QUICK_CITIES.map((city) => {
            const active = cityMatchesLocation(location, city);
            const key = `city-${city.id}`;
            return h('button', {
              key,
              type: 'button',
              className: 'lw-chip',
              'aria-pressed': active ? 'true' : 'false',
              'aria-disabled': busy ? 'true' : undefined,
              'aria-busy': selecting === key ? 'true' : undefined,
              onClick: () => { void choosePlace(placeFromCity(city, language), key); },
            },
            active ? h('span', { className: 'lw-chipDot', 'aria-hidden': 'true' }) : null,
            language === 'en' ? city.en : city.zh,
            selecting === key
              ? h(React.Fragment, null,
                h('span', { className: 'lw-spinner', 'aria-hidden': 'true' }),
                h('span', { className: 'lw-srOnly' }, t('selecting')))
              : null);
          })),
        searchStatus === 'success' && searchResults.length > 0
          ? h('div', { className: 'lw-results', role: 'group', 'aria-label': t('searchResultsLabel') },
            searchResults.map((place, index) => {
              const key = `result-${index}`;
              const coords = `${Number(place.latitude).toFixed(2)}, ${Number(place.longitude).toFixed(2)}`;
              const region = [regionLabel(place), coords].filter(Boolean).join(' · ');
              return h('button', {
                key,
                type: 'button',
                className: 'lw-result',
                'aria-disabled': busy ? 'true' : undefined,
                'aria-busy': selecting === key ? 'true' : undefined,
                onClick: () => { void choosePlace(place, key); },
              },
              h('span', { className: 'lw-resultMain' },
                h('span', { className: 'lw-resultName' }, place.name || coords),
                h('span', { className: 'lw-resultRegion' }, region)),
              h('span', { className: 'lw-resultRight' },
                selecting === key ? h('span', { className: 'lw-spinner', 'aria-hidden': 'true' }) : null,
                selecting === key ? t('selecting') : t('select')));
            }))
          : null,
        searchStatus === 'success' && searchResults.length === 0
          ? h('div', { className: 'lw-noResults', role: 'status' }, t('noResults'))
          : null,
        searchStatus === 'error' && searchNotice
          ? h('div', { className: 'lw-notice lw-noticeError', role: 'alert' },
            h('span', { className: 'lw-noticeIcon', 'aria-hidden': 'true' }, h(Glyph, { name: 'alert', size: 16 })),
            h('div', null,
              h('div', { className: 'lw-noticeTitle' }, searchNotice.title),
              h('div', { className: 'lw-noticeBody' }, searchNotice.text)))
          : null,
        h('details', {
          className: 'lw-coords',
          open: coordsOpen,
          onToggle: (event) => setCoordsOpen(event.currentTarget.open),
        },
        h('summary', null,
          h('span', { className: 'lw-chevron', 'aria-hidden': 'true' }, h(Glyph, { name: 'chevron', size: 13 })),
          t('coordinatesOpen')),
        h('form', { className: 'lw-coordForm', onSubmit: handleCoordinates, noValidate: true },
          h('label', { className: 'lw-field' },
            h('span', { className: 'lw-fieldLabel' }, t('latitude')),
            h('input', {
              type: 'text',
              inputMode: 'decimal',
              className: 'lw-input',
              value: latitude,
              onChange: (event) => { setLatitude(event.target.value); if (coordError) setCoordError(null); },
              placeholder: t('latitudePlaceholder'),
              autoComplete: 'off',
              spellCheck: false,
              maxLength: 12,
            })),
          h('label', { className: 'lw-field' },
            h('span', { className: 'lw-fieldLabel' }, t('longitude')),
            h('input', {
              type: 'text',
              inputMode: 'decimal',
              className: 'lw-input',
              value: longitude,
              onChange: (event) => { setLongitude(event.target.value); if (coordError) setCoordError(null); },
              placeholder: t('longitudePlaceholder'),
              autoComplete: 'off',
              spellCheck: false,
              maxLength: 12,
            })),
          h('button', {
            type: 'submit',
            className: 'lw-button',
            'aria-disabled': busy ? 'true' : undefined,
          },
            h('span', { className: 'lw-buttonIcon', 'aria-hidden': 'true' }, h(Glyph, { name: 'pin', size: 15 })),
            selecting === 'coordinates' ? t('selecting') : t('coordSubmit')),
          coordError ? h('p', { className: 'lw-fieldError', role: 'alert' }, coordError) : null)));

      let main;
      if (stateStatus === 'loading' && !state) {
        main = h(WeatherSkeleton, { t });
      } else if (stateStatus === 'error' && !state) {
        main = h('section', { className: 'lw-errorState', role: 'alert' },
          h('div', { className: 'lw-errorIcon', 'aria-hidden': 'true' }, h(Glyph, { name: 'alert', size: 25 })),
          h('h2', { className: 'lw-errorTitle' }, t('stateErrorTitle')),
          h('p', { className: 'lw-errorText' }, t('stateErrorBody')),
          stateError ? h('p', { className: 'lw-errorDetail' },
            `${(stateError && stateError.message) || ''}${stateError && stateError.status ? ` (HTTP ${stateError.status})` : ''}`) : null,
          h('button', { type: 'button', className: 'lw-button', onClick: () => setStateTick((value) => value + 1) },
            h('span', { className: 'lw-buttonIcon', 'aria-hidden': 'true' }, h(Glyph, { name: 'refresh', size: 15 })),
            t('retry')));
      } else if (!location) {
        main = h(EmptyState, { t });
      } else if (weatherStatus === 'loading' || weatherStatus === 'idle') {
        main = h(WeatherSkeleton, { t });
      } else if (weatherStatus === 'error') {
        main = h(WeatherErrorState, { t, error: weatherError, onRetry: () => setRefreshTick((value) => value + 1) });
      } else if (weather) {
        main = h(React.Fragment, null,
          h(Hero, { weather, language, t, updatedAt }),
          h(Details, { weather, language, t }),
          h(Forecast, { weather, language, t }),
          weather.attribution && weather.attribution.text
            ? h('p', { className: 'lw-attribution' }, weather.attribution.text)
            : null);
      } else {
        main = h(WeatherSkeleton, { t });
      }

      const activeProvider = state ? providerName(state.provider, t) : '';

      return h('div', { className: 'lw-root' },
        h('div', { className: 'lw-shell' },
          h('div', {
            className: 'lw-srOnly',
            role: 'status',
            'aria-live': 'polite',
            'aria-atomic': 'true',
          }, announcement),
          h('header', { className: 'lw-header' },
            h('div', { className: 'lw-brand' },
              h('div', { className: 'lw-brandMark', 'aria-hidden': 'true' }, h(WeatherArt, { kind: 'partly', size: 28 })),
              h('div', { className: 'lw-brandText' },
                h('h1', { className: 'lw-title' }, t('title')),
                h('p', { className: 'lw-subtitle' }, t('subtitle')))),
            h('div', { className: 'lw-headerActions' },
              state ? h('span', {
                className: 'lw-sourcePill',
                title: `${t('sourceLabel')}: ${activeProvider}`,
              }, h('span', { className: 'lw-sourceDot', 'aria-hidden': 'true' }), activeProvider) : null,
              h('button', {
                type: 'button',
                className: 'lw-button',
                disabled: !location,
                'aria-disabled': loadingLocationWeather ? 'true' : undefined,
                onClick: () => {
                  if (!location || loadingLocationWeather) return;
                  setRefreshTick((value) => value + 1);
                },
              },
              h('span', { className: loadingLocationWeather ? 'lw-buttonIcon lw-spinning' : 'lw-buttonIcon', 'aria-hidden': 'true' },
                h(Glyph, { name: 'refresh', size: 15 })),
              loadingLocationWeather ? t('refreshing') : t('refresh')))),
          cityBar,
          selectError
            ? h('div', { className: 'lw-notice lw-noticeError lw-noticeStandalone', role: 'alert' },
              h('span', { className: 'lw-noticeIcon', 'aria-hidden': 'true' }, h(Glyph, { name: 'alert', size: 16 })),
              h('div', { className: 'lw-noticeBody' }, chooseErrorText(selectError, t)))
            : null,
          main));
    }

    // ---------------------------------------------------------------------
    // Scoped stylesheet: only --dsw-alias-* theme tokens and color-mix().
    // ---------------------------------------------------------------------
    const CSS = `
.lw-root {
  box-sizing: border-box;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  padding: calc(28px + var(--dsh-frame-top-clearance, 0px)) 0 56px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.5;
  text-align: left;
  scrollbar-width: thin;
  scrollbar-color: var(--dsw-alias-border-l2) transparent;
}
.lw-root *, .lw-root *::before, .lw-root *::after { box-sizing: border-box; }
.lw-root button, .lw-root input { font-family: inherit; }
.lw-shell { width: 100%; max-width: 1080px; margin: 0 auto; padding: 0 32px; }
.lw-srOnly { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.lw-header { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin-bottom: 22px; }
.lw-brand { display: flex; align-items: center; gap: 14px; min-width: 0; }
.lw-brandMark { width: 46px; height: 46px; flex: none; display: grid; place-items: center; border-radius: 14px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent); }
.lw-brandText { min-width: 0; }
.lw-title { margin: 0; font-size: 24px; line-height: 1.25; font-weight: 650; letter-spacing: -0.01em; color: var(--dsw-alias-label-primary); }
.lw-subtitle { margin: 3px 0 0; font-size: 13px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }
.lw-headerActions { display: flex; align-items: center; gap: 10px; flex: none; }
.lw-sourcePill { display: inline-flex; align-items: center; gap: 8px; height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 12px; white-space: nowrap; }
.lw-sourceDot { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); }
.lw-button { appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 36px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 500; line-height: 1; white-space: nowrap; cursor: pointer; transition: background-color .15s ease, border-color .15s ease, color .15s ease, opacity .15s ease; }
.lw-button:hover:not(:disabled):not([aria-disabled="true"]) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, var(--dsw-alias-bg-layer-1)); border-color: var(--dsw-alias-border-l2); }
.lw-button:disabled, .lw-button[aria-disabled="true"] { opacity: .5; cursor: default; }
.lw-button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.lw-buttonPrimary { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 82%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 82%, var(--dsw-alias-label-primary)); color: var(--dsw-alias-bg-base); font-weight: 600; }
.lw-buttonPrimary:hover:not(:disabled):not([aria-disabled="true"]) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 74%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 74%, var(--dsw-alias-label-primary)); }
.lw-buttonIcon { display: inline-flex; flex: none; }
.lw-spinning { animation: lw-spin .9s linear infinite; }
.lw-spinner { display: inline-block; width: 13px; height: 13px; flex: none; border-radius: 50%; border: 2px solid color-mix(in srgb, currentColor 25%, transparent); border-top-color: currentColor; animation: lw-spin .8s linear infinite; }
.lw-citybar { margin-bottom: 22px; padding: 14px 16px 13px; border-radius: 16px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); }
.lw-searchRow { display: flex; align-items: center; gap: 10px; }
.lw-searchField { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 9px; height: 38px; padding: 0 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary); transition: border-color .15s ease, box-shadow .15s ease, color .15s ease; }
.lw-searchField:focus-within { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); color: var(--dsw-alias-label-primary); }
.lw-searchField input { flex: 1; width: 100%; min-width: 0; height: 100%; margin: 0; padding: 0; border: 0; outline: 0; background: transparent; color: var(--dsw-alias-label-primary); font-size: 13px; }
.lw-searchField input::placeholder { color: var(--dsw-alias-label-secondary); opacity: .72; }
.lw-searchRow .lw-button { height: 38px; flex: none; }
.lw-quickRow { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.lw-quickLabel { font-size: 12px; color: var(--dsw-alias-label-secondary); margin-right: 1px; white-space: nowrap; }
.lw-chip { appearance: none; display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1; cursor: pointer; transition: background-color .15s ease, border-color .15s ease, color .15s ease, opacity .15s ease; }
.lw-chip:hover:not(:disabled):not([aria-disabled="true"]) { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); }
.lw-chip[aria-pressed="true"] { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
.lw-chip:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.lw-chip:disabled, .lw-chip[aria-disabled="true"] { opacity: .55; cursor: default; }
.lw-chipDot { width: 5px; height: 5px; border-radius: 50%; background: var(--dsw-alias-brand-primary); flex: none; }
.lw-results { margin-top: 12px; padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l1); display: flex; flex-direction: column; gap: 2px; }
.lw-result { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 9px 10px; border: 0; border-radius: 9px; background: transparent; color: var(--dsw-alias-label-primary); font-size: 13px; text-align: left; cursor: pointer; transition: background-color .12s ease, opacity .12s ease; }
.lw-result:hover:not(:disabled):not([aria-disabled="true"]) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }
.lw-result:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.lw-result:disabled, .lw-result[aria-disabled="true"] { opacity: .6; cursor: default; }
.lw-resultMain { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
.lw-resultName { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lw-resultRegion { font-size: 12px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lw-resultRight { flex: none; display: inline-flex; align-items: center; gap: 7px; font-size: 12px; color: var(--dsw-alias-label-primary); font-weight: 550; }
.lw-noResults { margin-top: 11px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.lw-notice { display: flex; align-items: flex-start; gap: 9px; margin-top: 11px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.lw-noticeError { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 25%, transparent); }
.lw-noticeStandalone { margin: -6px 0 18px; }
.lw-noticeIcon { flex: none; margin-top: 2px; color: var(--dsw-alias-state-error-primary); }
.lw-noticeTitle { color: var(--dsw-alias-label-primary); font-weight: 600; }
.lw-noticeBody { margin-top: 1px; min-width: 0; overflow-wrap: anywhere; }
.lw-coords { margin-top: 11px; }
.lw-coords > summary { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; user-select: none; list-style: none; font-size: 12px; color: var(--dsw-alias-label-secondary); border-radius: 6px; padding: 2px 4px 2px 0; }
.lw-coords > summary::-webkit-details-marker { display: none; }
.lw-coords > summary:hover { color: var(--dsw-alias-label-primary); }
.lw-coords > summary:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.lw-chevron { display: inline-flex; transition: transform .15s ease; }
.lw-coords[open] .lw-chevron { transform: rotate(90deg); }
.lw-coordForm { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 10px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--dsw-alias-border-l1); }
.lw-field { display: flex; flex-direction: column; gap: 5px; flex: 1 1 140px; min-width: 0; }
.lw-fieldLabel { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.lw-input { height: 36px; width: 100%; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 13px; outline: none; font-variant-numeric: tabular-nums; transition: border-color .15s ease, box-shadow .15s ease; }
.lw-input:focus { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); }
.lw-input::placeholder { color: var(--dsw-alias-label-secondary); opacity: .7; }
.lw-coordForm .lw-button { flex: none; }
.lw-fieldError { flex-basis: 100%; margin: 0; font-size: 12px; color: var(--dsw-alias-state-error-primary); }
.lw-loading { display: flex; flex-direction: column; gap: 16px; }
.lw-skeleton { border-radius: 18px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); animation: lw-pulse 1.5s ease-in-out infinite; }
.lw-skeletonHero { height: 252px; border-radius: 22px; }
.lw-skeletonRow { display: grid; gap: 10px; grid-template-columns: repeat(6, minmax(0, 1fr)); }
.lw-skeletonTile { height: 86px; border-radius: 14px; }
.lw-skeletonRowDays { gap: 12px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.lw-skeletonDay { height: 204px; border-radius: 16px; }
.lw-empty { position: relative; overflow: hidden; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 58px 24px 64px; border-radius: 22px; border: 1px solid var(--dsw-alias-border-l1); background: radial-gradient(110% 120% at 78% 0%, color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent) 0%, transparent 58%), var(--dsw-alias-bg-layer-1); }
.lw-emptyArt { display: grid; place-items: center; width: 150px; height: 150px; margin-bottom: 12px; color: var(--dsw-alias-brand-primary); }
.lw-emptyTitle { margin: 0; max-width: 560px; font-size: 20px; line-height: 1.4; font-weight: 650; letter-spacing: -0.01em; }
.lw-emptyText { max-width: 500px; margin: 10px 0 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.75; }
.lw-errorState { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 48px 24px 52px; border-radius: 22px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.lw-errorIcon { width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center; color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 11%, transparent); margin-bottom: 16px; }
.lw-errorTitle { margin: 0; font-size: 18px; font-weight: 650; line-height: 1.4; }
.lw-errorText { max-width: 520px; margin: 9px 0 18px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.7; overflow-wrap: anywhere; }
.lw-errorDetail { max-width: 560px; margin: -8px 0 18px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.6; overflow-wrap: anywhere; }
.lw-hero { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 24px; min-height: 252px; padding: 30px 36px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 22px; background: linear-gradient(118deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-layer-1)) 0%, var(--dsw-alias-bg-layer-1) 55%); }
.lw-heroInfo { position: relative; z-index: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; }
.lw-placeRow { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; max-width: 100%; }
.lw-placeIcon { display: inline-flex; color: var(--dsw-alias-brand-primary); }
.lw-placeName { margin: 0; font-size: 17px; line-height: 1.4; font-weight: 650; overflow-wrap: anywhere; }
.lw-placeRegion { font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.lw-tempRow { display: flex; align-items: flex-start; gap: 6px; margin-top: 14px; }
.lw-tempValue { font-size: 78px; line-height: 0.94; font-weight: 300; letter-spacing: -0.045em; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-primary); }
.lw-tempUnit { margin-top: 7px; font-size: 22px; line-height: 1; font-weight: 450; color: var(--dsw-alias-label-secondary); letter-spacing: -0.01em; }
.lw-conditionRow { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 10px; margin-top: 16px; }
.lw-condition { font-size: 17px; line-height: 1.4; font-weight: 550; color: var(--dsw-alias-label-primary); }
.lw-feels { display: inline-flex; align-items: center; min-height: 25px; padding: 0 9px; border-radius: 999px; font-size: 12px; color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }
.lw-heroMeta { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-top: 18px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.lw-heroArt { position: relative; flex: none; width: 182px; height: 182px; display: grid; place-items: center; color: var(--dsw-alias-brand-primary); }
.lw-heroArt::before { content: ''; position: absolute; inset: 2px; border-radius: 50%; background: radial-gradient(circle at 40% 35%, color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent) 0%, color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, transparent) 55%, transparent 72%); }
.lw-heroArt > svg { position: relative; z-index: 1; filter: drop-shadow(0 10px 22px color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent)); }
.lw-panel { margin-top: 18px; padding: 20px 22px 22px; border-radius: 18px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.lw-sectionTitle { margin: 0; font-size: 14px; line-height: 1.4; font-weight: 600; letter-spacing: 0.01em; color: var(--dsw-alias-label-primary); }
.lw-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(132px, 1fr)); gap: 10px; margin-top: 14px; }
.lw-metric { min-width: 0; padding: 13px 14px 14px; border-radius: 12px; background: var(--dsw-alias-bg-layer-2); border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 75%, transparent); }
.lw-metricLabel { font-size: 12px; line-height: 1.45; color: var(--dsw-alias-label-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lw-metricValueRow { display: flex; align-items: baseline; gap: 4px; margin-top: 5px; min-width: 0; }
.lw-metricValue { font-size: 21px; line-height: 1.2; font-weight: 550; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; white-space: nowrap; }
.lw-metricUnit { font-size: 11px; line-height: 1.4; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.lw-forecast { margin-top: 22px; }
.lw-sectionHead { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
.lw-sectionHint { font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.lw-days { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.lw-day { display: flex; flex-direction: column; min-width: 0; padding: 18px 18px 16px; border-radius: 16px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.lw-dayToday { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l1)); }
.lw-dayHead { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.lw-dayName { font-size: 14px; line-height: 1.4; font-weight: 600; color: var(--dsw-alias-label-primary); }
.lw-dayDate { margin-top: 2px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.lw-dayArt { flex: none; display: inline-flex; color: var(--dsw-alias-brand-primary); margin: -3px -2px 0 0; }
.lw-dayCond { margin-top: 5px; font-size: 13px; line-height: 1.5; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.lw-dayTemps { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 8px; margin-top: 10px; font-variant-numeric: tabular-nums; }
.lw-dayMax { font-size: 24px; line-height: 1.25; font-weight: 550; letter-spacing: -0.02em; color: var(--dsw-alias-label-primary); }
.lw-dayMin { font-size: 14px; line-height: 1.4; color: var(--dsw-alias-label-secondary); }
.lw-dayPrecip { margin-top: 14px; padding-top: 11px; border-top: 1px solid var(--dsw-alias-border-l1); }
.lw-dayPrecipTop { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.lw-dayPrecipLabel { display: inline-flex; align-items: center; gap: 5px; }
.lw-dayPop { color: var(--dsw-alias-label-primary); font-weight: 550; font-variant-numeric: tabular-nums; }
.lw-bar { height: 4px; margin-top: 8px; border-radius: 999px; overflow: hidden; background: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent); }
.lw-bar > span { display: block; height: 100%; border-radius: inherit; background: var(--dsw-alias-brand-primary); transition: width .35s ease; }
.lw-dayWind { display: flex; align-items: center; gap: 5px; margin-top: 10px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.lw-attribution { margin: 18px 0 0; font-size: 11px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }
@keyframes lw-spin { to { transform: rotate(360deg); } }
@keyframes lw-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .48; } }
@media (max-width: 960px) {
  .lw-shell { padding: 0 22px; }
  .lw-tempValue { font-size: 68px; }
  .lw-metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .lw-skeletonRow { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 720px) {
  .lw-root { padding-top: calc(20px + var(--dsh-frame-top-clearance, 0px)); }
  .lw-shell { padding: 0 16px; }
  .lw-subtitle { display: none; }
  .lw-hero { padding: 24px 22px; min-height: 220px; }
  .lw-heroArt { width: 128px; height: 128px; }
  .lw-heroArt > svg { width: 122px; height: 122px; }
  .lw-tempValue { font-size: 58px; }
  .lw-days, .lw-skeletonRowDays { grid-template-columns: 1fr; }
  .lw-metrics, .lw-skeletonRow { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .lw-searchRow { flex-wrap: wrap; }
  .lw-searchField { flex-basis: 100%; }
  .lw-searchRow .lw-button { width: 100%; }
  .lw-coordForm .lw-button { width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  .lw-root *, .lw-root *::before, .lw-root *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; transition-duration: .001ms !important; }
}
`;

    // ---------------------------------------------------------------------
    // Client plugin entry
    // ---------------------------------------------------------------------
    function apply(ctx) {
      ctx.effect(() => {
        let style = document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`);
        if (!style) {
          style = document.createElement('style');
          style.dataset.pluginCss = STYLE_ID;
          document.head.appendChild(style);
        }
        style.textContent = CSS;
        return () => { style.remove(); };
      }, 'local-weather-desktop: styles');

      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'local-weather-desktop: dictionaries');

      const translate = ctx.locale.bind(NS);

      // The sidebar's global panel list owns the row button and dispatches the
      // matching keyed `main` panel when the row is clicked.
      ctx.slots.inject('sidebar.panellist', () => {
        const offMain = ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, WeatherPage);
        const offRow = ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 20,
          label: () => translate('nav'),
          locale: NS,
        }, SidebarWeatherIcon);
        return () => {
          if (typeof offRow === 'function') offRow();
          if (typeof offMain === 'function') offMain();
        };
      });
    }

    return { inject: ['slots', 'locale'], apply };
  },
});
