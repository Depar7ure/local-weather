import { createWeatherService } from './core/service.js';
import { WeatherError } from './core/errors.js';
import {
  compassText,
  formatWeatherResult,
  isEnglish,
  placeLabel,
  providerLabel,
} from './core/format.js';
import { WEATHER_MCP_TOOLS, createWeatherMcpHandlers } from './mcp.js';

export const name = 'local-weather';

function shortToast(message, max = 40) {
  const normalized = String(message || '').replace(/\s+/g, ' ').trim();
  return normalized.length > max ? `${normalized.slice(0, max - 1)}…` : normalized;
}

function errorMessage(error) {
  if (error instanceof WeatherError) return error.message;
  if (error && typeof error.message === 'string') return error.message;
  return String(error || '未知错误');
}

function languageFromLocale(locale) {
  return isEnglish(locale) ? 'en' : 'zh';
}

function formField(value, key) {
  if (!value || typeof value !== 'object') return undefined;
  const lookup = (container) => {
    if (!container || typeof container !== 'object') return undefined;
    if (Object.prototype.hasOwnProperty.call(container, `data.${key}`)) return container[`data.${key}`];
    if (Object.prototype.hasOwnProperty.call(container, key)) return container[key];
    return undefined;
  };
  // dsh-go 表单提交形状：{ values: { 'data.apiHost': '...', ... } }
  const submitted = lookup(value.values);
  if (submitted !== undefined) return submitted;
  const direct = lookup(value);
  if (direct !== undefined) return direct;
  if (value.data && typeof value.data === 'object') {
    const nested = formField(value.data, key);
    if (nested !== undefined) return nested;
  }
  if (value.value && typeof value.value === 'object') {
    const nested = formField(value.value, key);
    if (nested !== undefined) return nested;
  }
  return undefined;
}

function finite(value) {
  return value !== undefined && value !== null && Number.isFinite(Number(value));
}

function temperatureText(item) {
  if (!item || !finite(item.value)) return '—';
  return `${Number(item.value).toFixed(1)}${item.unit || '°C'}`;
}

function windText(current, language) {
  if (!current || !finite(current.windSpeed?.value)) return '';
  const en = isEnglish(language);
  const direction = compassText(current.windCompass, language)
    || (finite(current.windDegree) ? `${Math.round(Number(current.windDegree))}°` : '');
  const scale = finite(current.windScale) ? (en ? ` force ${current.windScale}` : ` ${current.windScale}级`) : '';
  return `${direction} ${Number(current.windSpeed.value).toFixed(1)}${current.windSpeed.unit || 'm/s'}${scale}`.trim();
}

function timeText(value) {
  if (!value) return '';
  return String(value).replace('T', ' ').replace(/([+-]\d{2}:\d{2}|Z)$/, '');
}

function buildForecastModel(state, result, language, searchResults, errorText = '') {
  const en = isEnglish(language);
  const current = result?.current;
  const rows = [];
  if (current) {
    if (finite(current.apparentTemperature?.value)) {
      rows.push([en ? 'Feels like' : '体感', temperatureText(current.apparentTemperature)]);
    }
    if (finite(current.humidity)) rows.push([en ? 'Humidity' : '湿度', `${Math.round(Number(current.humidity))}%`]);
    const wind = windText(current, language);
    if (wind) rows.push([en ? 'Wind' : '风', wind]);
    if (finite(current.precipitation?.value)) {
      rows.push([en ? 'Precipitation' : '降水', `${Number(current.precipitation.value).toFixed(1)}${current.precipitation.unit || 'mm'}`]);
    }
    if (finite(current.pressure?.value)) {
      rows.push([en ? 'Pressure' : '气压', `${Number(current.pressure.value).toFixed(1)}${current.pressure.unit || 'hPa'}`]);
    }
    if (finite(current.visibility?.value)) {
      const value = Number(current.visibility.value);
      const unit = current.visibility.unit || 'm';
      rows.push([en ? 'Visibility' : '能见度', unit === 'm' ? `${(value / 1000).toFixed(1)} km` : `${value.toFixed(1)} ${unit}`]);
    }
    if (finite(current.uvIndex)) rows.push([en ? 'UV index' : '紫外线', String(current.uvIndex)]);
    if (finite(current.cloudCover)) rows.push([en ? 'Cloud cover' : '云量', `${Math.round(Number(current.cloudCover))}%`]);
  }
  const dailyItems = Array.isArray(result?.daily) ? result.daily.map((day) => {
    const condition = day.condition + (day.conditionNight ? ` / ${day.conditionNight}` : '');
    const wind = windText({
      windSpeed: day.windSpeedMax,
      windCompass: day.windCompass,
      windDegree: day.windDegree,
    }, language);
    return {
      title: `${day.date || '-'}  ${condition || '-'}`,
      subtitle: `${temperatureText(day.tempMin)} ~ ${temperatureText(day.tempMax)}${wind ? ` · ${wind}` : ''}`,
      trailing: finite(day.precipitationProbability) ? `${Math.round(Number(day.precipitationProbability))}%` : '',
    };
  }) : [];
  const place = state.location;
  const baseCondition = current?.condition
    || (place
      ? (en ? 'Loading weather…' : '正在查询天气…')
      : (en ? 'Search for a city below' : '在下方搜索并选择城市'));
  return {
    providerName: providerLabel(state.provider, language),
    locationLabel: place ? placeLabel(place) : (en ? 'No city selected' : '尚未选择城市'),
    temperatureText: current ? temperatureText(current.temperature) : '—',
    conditionText: errorText ? '—' : baseCondition,
    currentRows: rows,
    dailyItems,
    searchResults: searchResults || [],
    statusText: errorText
      ? `${en ? 'Weather unavailable: ' : '天气暂时没有加载成功：'}${errorText}`
      : result
        ? `${en ? 'Updated' : '更新于'} ${timeText(result.current?.time) || '-'}`
        : '',
    attributionText: result?.attribution?.text || '',
  };
}

function searchResultItems(places, language) {
  const en = isEnglish(language);
  return places.map((place) => {
    const region = [place.admin2, place.admin1, place.country].filter(Boolean).join(' / ');
    return {
      title: place.name || `${Number(place.latitude).toFixed(2)},${Number(place.longitude).toFixed(2)}`,
      subtitle: region || `${Number(place.latitude).toFixed(2)}, ${Number(place.longitude).toFixed(2)}`,
      trailing: en ? 'Select' : '选择',
      action: {
        id: 'chooseCity',
        args: {
          name: place.name || '',
          latitude: place.latitude,
          longitude: place.longitude,
          country: place.country || '',
          admin1: place.admin1 || '',
          admin2: place.admin2 || '',
          timezone: place.timezone || '',
          source: place.source || '',
        },
      },
    };
  });
}

function buildSetupModel(state, language) {
  const en = isEnglish(language);
  const q = state.qweather || {};
  const apiKeyState = q.hasApiKey
    ? (en ? 'API key saved' : 'API KEY 已保存')
    : (en ? 'API key not saved' : 'API KEY 未保存');
  const jwtState = q.hasPrivateKey
    ? (en ? 'JWT private key saved' : 'JWT 私钥已生成')
    : (en ? 'JWT private key not generated' : 'JWT 私钥未生成');
  return {
    providerText: `${en ? 'Active source' : '当前数据源'}：${providerLabel(state.provider, language)}`,
    apiHost: q.apiHost || '',
    authType: q.authType === 'apikey' ? 'apikey' : 'jwt',
    keyId: q.keyId || '',
    projectId: q.projectId || '',
    developerId: q.developerId || '',
    apiKeyInput: '',
    publicKeyPem: q.publicKeyPem || '',
    securitySummary: `${apiKeyState} · ${jwtState}`,
    keyHint: en
      ? 'Generate an Ed25519 key pair here. Paste the public key into the QWeather console. The private key stays on this device. Generating a new key invalidates the previous QWeather credential.'
      : '在这里生成 Ed25519 密钥对，把公钥粘贴到和风天气控制台。私钥只保存在本机；生成新密钥会使旧凭据失效，需要重新上传公钥。',
    errorText: q.configured
      ? ''
      : (en ? 'QWeather is not fully configured yet.' : '和风天气还没有配置完整。'),
  };
}

function forecastView(caps) {
  const en = isEnglish(caps?.locale);
  const L = (zh, eng) => (en ? eng : zh);
  return {
    v: 2,
    type: 'stack',
    title: L('随身天气', 'Pocket weather'),
    children: [
      { type: 'text', text: { $: 'data.locationLabel' } },
      {
        type: 'metric',
        label: L('当前气温', 'Current temperature'),
        value: { $: 'data.temperatureText' },
        caption: { $: 'data.conditionText' },
      },
      { type: 'keyValue', items: { $: 'data.currentRows' } },
      { type: 'text', text: { $: 'data.statusText' }, tone: 'muted' },
      { type: 'text', text: L('未来几天', 'Next days') },
      { type: 'list', items: { $: 'data.dailyItems' } },
      {
        type: 'form',
        label: L('搜索城市', 'Search city'),
        children: [
          {
            type: 'textField',
            label: L('城市名称', 'City name'),
            bind: 'data.cityQuery',
            placeholder: L('例如：北京', 'e.g. London'),
            maxLength: 80,
          },
        ],
        submit: 'searchCity',
        submitLabel: L('搜索', 'Search'),
      },
      { type: 'list', items: { $: 'data.searchResults' } },
      {
        type: 'actions',
        items: [
          { label: L('刷新', 'Refresh'), action: 'refresh', icon: 'refresh' },
          { label: L('数据源', 'Sources'), action: 'openSetup', icon: 'settings' },
        ],
      },
      { type: 'text', text: { $: 'data.providerName' }, tone: 'muted' },
      { type: 'text', text: { $: 'data.attributionText' }, tone: 'muted' },
    ],
  };
}

function setupView(caps) {
  const en = isEnglish(caps?.locale);
  const L = (zh, eng) => (en ? eng : zh);
  return {
    v: 2,
    type: 'stack',
    title: L('天气数据源', 'Weather sources'),
    children: [
      { type: 'text', text: { $: 'data.providerText' } },
      {
        type: 'actions',
        items: [
          { label: 'Open-Meteo', action: 'useOpenMeteo', icon: 'globe' },
          { label: L('和风天气', 'QWeather'), action: 'useQWeather', icon: 'cloud' },
        ],
      },
      {
        type: 'callout',
        text: L(
          'Open-Meteo 免密钥；和风天气需要控制台分配的 API Host 与凭据。',
          'Open-Meteo needs no key. QWeather needs the API Host and credentials from its console.',
        ),
        tone: 'info',
      },
      { type: 'divider' },
      { type: 'text', text: L('和风天气设置', 'QWeather settings') },
      {
        type: 'form',
        label: L('和风天气凭据', 'QWeather credentials'),
        children: [
          {
            type: 'textField',
            label: L('API Host', 'API Host'),
            bind: 'data.apiHost',
            placeholder: 'abcxyz.qweatherapi.com',
            maxLength: 253,
          },
          {
            type: 'segmented',
            label: L('认证方式', 'Authentication'),
            bind: 'data.authType',
            options: [
              { label: 'JWT', value: 'jwt' },
              { label: 'API KEY', value: 'apikey' },
            ],
          },
          { type: 'textField', label: 'kid', bind: 'data.keyId', maxLength: 100 },
          { type: 'textField', label: 'sub', bind: 'data.projectId', maxLength: 100 },
          { type: 'textField', label: 'iss', bind: 'data.developerId', maxLength: 100 },
        ],
        submit: 'saveQWeather',
        submitLabel: L('保存设置', 'Save settings'),
      },
      {
        type: 'form',
        label: L('API KEY（输入框可见，请勿在他人面前输入）', 'API key (visible input; stored locally)'),
        children: [
          {
            type: 'textField',
            label: L('API KEY，留空则不修改', 'API key; leave blank to keep current'),
            bind: 'data.apiKeyInput',
            maxLength: 300,
          },
        ],
        submit: 'saveApiKey',
        submitLabel: L('保存 API KEY', 'Save API key'),
      },
      { type: 'text', text: { $: 'data.securitySummary' }, tone: 'muted' },
      { type: 'divider' },
      { type: 'text', text: L('JWT 签名密钥', 'JWT signing key') },
      { type: 'text', text: { $: 'data.keyHint' }, tone: 'muted' },
      { type: 'text', text: { $: 'data.publicKeyPem' }, tone: 'muted' },
      {
        type: 'confirm',
        id: 'confirmGenerateKey',
        confirmLabel: L('生成新密钥', 'Generate key'),
        cancelLabel: L('取消', 'Cancel'),
      },
      {
        type: 'actions',
        items: [
          { label: L('复制公钥', 'Copy public key'), action: 'copyPublicKey', icon: 'copy' },
          { label: L('检查连接', 'Check connection'), action: 'verifyQWeather', icon: 'check' },
        ],
      },
      {
        type: 'confirm',
        id: 'clearQWeather',
        confirmLabel: L('清除和风凭据', 'Clear QWeather secrets'),
        cancelLabel: L('取消', 'Cancel'),
      },
      {
        type: 'actions',
        items: [
          { label: L('返回天气', 'Back to weather'), action: 'openForecast', icon: 'cloud' },
        ],
      },
      { type: 'text', text: { $: 'data.errorText' }, tone: 'muted' },
    ],
  };
}

function registerTool(ctx, service) {
  const tool = {
    name: 'weather_query',
    description: '查询一个城市的当前天气和未来几天的预报。默认使用 Open-Meteo；也可以在配置中切换到和风天气。',
    parameters: {
      type: 'object',
      properties: {
        location: {
          type: 'string',
          description: '城市名称，例如“北京”。未提供时可使用插件中已选择的城市。',
        },
        latitude: {
          type: 'number',
          minimum: -90,
          maximum: 90,
          description: '纬度；与 longitude 一起使用时可以省略 location。',
        },
        longitude: {
          type: 'number',
          minimum: -180,
          maximum: 180,
          description: '经度；与 latitude 一起使用时可以省略 location。',
        },
        provider: {
          type: 'string',
          enum: ['open-meteo', 'qweather'],
          description: '可选：覆盖插件当前的数据源。',
        },
        days: {
          type: 'integer',
          minimum: 1,
          maximum: 7,
          description: '每日预报天数，默认 3。',
        },
        language: {
          type: 'string',
          enum: ['zh', 'en'],
          description: '输出语言，默认 zh。',
        },
      },
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          provider: { type: 'string' },
          providerName: { type: 'string' },
          language: { type: 'string' },
        },
        required: ['provider'],
        additionalProperties: true,
      },
      render(args, value) {
        return [{
          type: 'text',
          text: formatWeatherResult(value, args?.language || value?.language || 'zh'),
        }];
      },
    },
    isConcurrencySafe: () => true,
    async execute(args, exec) {
      return service.getWeather({ ...args, signal: exec?.signal });
    },
  };
  const register = (c) => {
    if (!c || !c.tools || typeof c.tools.register !== 'function') return;
    if (typeof c.effect === 'function') c.effect(() => c.tools.register(tool));
    else c.tools.register(tool);
  };
  if (ctx.inject) ctx.inject(['tools'], (inner) => register(inner));
  else register(ctx);
}

function registerDshGo(ctx, service) {
  let forecastSearch = [];
  let forecastRevision = 0;

  async function refreshForecast(language, signal) {
    const revision = ++forecastRevision;
    const state = service.snapshot();
    if (!state.location) {
      return buildForecastModel(state, null, language, forecastSearch, '');
    }
    try {
      const result = await service.getWeather({
        location: state.location,
        provider: state.provider,
        days: 3,
        language,
        signal,
      });
      if (revision !== forecastRevision) return null;
      return buildForecastModel(state, result, language, forecastSearch, '');
    } catch (error) {
      if (revision !== forecastRevision) return null;
      return buildForecastModel(state, null, language, forecastSearch, errorMessage(error));
    }
  }

  ctx.dshGo.on('show', () => ({ open: 'panel:forecast' }));

  ctx.dshGo.panel('forecast', {
    view: (scope, caps) => forecastView(caps),
    data: (scope, emit, caps) => {
      const language = languageFromLocale(caps?.locale);
      let stopped = false;
      const controller = new AbortController();
      const state = service.snapshot();
      emit(buildForecastModel(state, null, language, forecastSearch, ''));
      if (state.location) {
        refreshForecast(language, controller.signal).then((model) => {
          if (!stopped && model) emit(model);
        });
      }
      return () => {
        stopped = true;
        controller.abort();
      };
    },
    actions: {
      refresh: (scope, event) => {
        const language = languageFromLocale(event?.locale);
        const state = service.snapshot();
        if (!state.location) return { patch: buildForecastModel(state, null, language, forecastSearch, '') };
        return {
          pending: {
            label: isEnglish(language) ? 'Refreshing' : '正在刷新',
            timeoutMs: 60000,
          },
          result: async (signal) => {
            const model = await refreshForecast(language, signal);
            return model ? { patch: model } : { toast: isEnglish(language) ? 'Outdated result' : '结果已过期，请重试' };
          },
        };
      },
      openSetup: () => ({ open: 'panel:setup' }),
      searchCity: (scope, event) => {
        const language = languageFromLocale(event?.locale);
        const query = String(formField(event?.value, 'cityQuery') || '').trim();
        if (!query) return { toast: isEnglish(language) ? 'Enter a city name first' : '请先输入城市名称' };
        return {
          pending: {
            label: isEnglish(language) ? 'Searching' : '正在搜索',
            timeoutMs: 60000,
          },
          result: async (signal) => {
            try {
              const provider = service.snapshot().provider;
              const places = await service.searchPlaces(query, { provider, language, signal });
              forecastSearch = searchResultItems(places, language);
              return {
                patch: { searchResults: forecastSearch },
                toast: places.length
                  ? (isEnglish(language) ? `${places.length} places` : `找到 ${places.length} 个地点`)
                  : (isEnglish(language) ? 'No matching city' : '没有找到匹配的城市'),
              };
            } catch (error) {
              return { toast: shortToast(errorMessage(error)) };
            }
          },
        };
      },
      chooseCity: (scope, event) => {
        const language = languageFromLocale(event?.locale);
        const place = event?.value;
        if (!place || typeof place !== 'object') {
          return { toast: isEnglish(language) ? 'Invalid location' : '地点信息无效' };
        }
        try {
          const state = service.snapshot();
          service.setLocation(place, state.provider);
          forecastSearch = [];
          return {
            pending: {
              label: isEnglish(language) ? 'Loading weather' : '正在查询天气',
              timeoutMs: 60000,
            },
            result: async (signal) => {
              const model = await refreshForecast(language, signal);
              return model ? { patch: model } : { toast: isEnglish(language) ? 'Outdated result' : '结果已过期，请重试' };
            },
          };
        } catch (error) {
          return { toast: shortToast(errorMessage(error)) };
        }
      },
    },
  });

  ctx.dshGo.panel('setup', {
    view: (scope, caps) => setupView(caps),
    data: (scope, emit, caps) => {
      const language = languageFromLocale(caps?.locale);
      let stopped = false;
      emit(buildSetupModel(service.snapshot(), language));
      service.status().then((status) => {
        if (!stopped) emit(buildSetupModel(status, language));
      }).catch(() => {});
      return () => {
        stopped = true;
      };
    },
    actions: {
      useOpenMeteo: async (scope, event) => {
        service.setProvider('open-meteo');
        const language = languageFromLocale(event?.locale);
        const status = await service.status();
        return {
          patch: buildSetupModel(status, language),
          toast: isEnglish(language) ? 'Using Open-Meteo' : '已切换到 Open-Meteo',
        };
      },
      useQWeather: async (scope, event) => {
        service.setProvider('qweather');
        const language = languageFromLocale(event?.locale);
        const status = await service.status();
        return {
          patch: buildSetupModel(status, language),
          toast: isEnglish(language) ? 'Using QWeather' : '已切换到和风天气',
        };
      },
      saveQWeather: async (scope, event) => {
        const language = languageFromLocale(event?.locale);
        try {
          const patch = {};
          for (const key of ['apiHost', 'authType', 'keyId', 'projectId', 'developerId']) {
            const value = formField(event?.value, key);
            if (value !== undefined) patch[key] = value;
          }
          if (!Object.keys(patch).length) {
            return { toast: isEnglish(language) ? 'Form values were not received' : '没有读到表单内容，请重启引擎后再试' };
          }
          service.saveQWeatherSettings(patch);
          const status = await service.status();
          return {
            patch: buildSetupModel(status, language),
            toast: isEnglish(language) ? 'QWeather settings saved' : '和风天气设置已保存',
          };
        } catch (error) {
          return { toast: shortToast(errorMessage(error)) };
        }
      },
      saveApiKey: async (scope, event) => {
        const language = languageFromLocale(event?.locale);
        const apiKey = String(formField(event?.value, 'apiKeyInput') || '').trim();
        if (!apiKey) return { toast: isEnglish(language) ? 'API key is empty' : '请先输入 API KEY' };
        try {
          await service.saveQWeatherSecrets({ apiKey });
          const status = await service.status();
          return {
            patch: buildSetupModel(status, language),
            toast: isEnglish(language) ? 'API key saved locally' : 'API KEY 已保存在本机',
          };
        } catch (error) {
          return { toast: shortToast(errorMessage(error)) };
        }
      },
      confirmGenerateKey: async (scope, event) => {
        const language = languageFromLocale(event?.locale);
        if (!event?.value?.confirmed) return { toast: isEnglish(language) ? 'Cancelled' : '已取消' };
        try {
          await service.generateQWeatherKey();
          const status = await service.status();
          return {
            patch: buildSetupModel(status, language),
            toast: isEnglish(language) ? 'New key generated' : '已生成新密钥，请上传公钥',
          };
        } catch (error) {
          return { toast: shortToast(errorMessage(error)) };
        }
      },
      copyPublicKey: (scope, event) => {
        const language = languageFromLocale(event?.locale);
        const pem = service.snapshot().qweather.publicKeyPem;
        if (!pem) return { toast: isEnglish(language) ? 'Generate a key first' : '请先生成密钥' };
        return {
          copy: pem,
          toast: isEnglish(language) ? 'Public key copied' : '公钥已复制',
        };
      },
      verifyQWeather: (scope, event) => {
        const language = languageFromLocale(event?.locale);
        return {
          pending: {
            label: isEnglish(language) ? 'Checking QWeather' : '正在检查和风',
            timeoutMs: 60000,
          },
          result: async (signal) => {
            try {
              await service.verifyQWeather({ signal });
              return { toast: isEnglish(language) ? 'QWeather connection works' : '和风天气连接正常' };
            } catch (error) {
              return { toast: shortToast(errorMessage(error)) };
            }
          },
        };
      },
      clearQWeather: async (scope, event) => {
        const language = languageFromLocale(event?.locale);
        if (!event?.value?.confirmed) return { toast: isEnglish(language) ? 'Cancelled' : '已取消' };
        try {
          await service.clearQWeatherSecrets();
          const status = await service.status();
          return {
            patch: buildSetupModel(status, language),
            toast: isEnglish(language) ? 'QWeather secrets cleared' : '已清除和风天气凭据',
          };
        } catch (error) {
          return { toast: shortToast(errorMessage(error)) };
        }
      },
      openForecast: () => ({ open: 'panel:forecast' }),
    },
  });
}

export function apply(ctx) {
  const service = createWeatherService({ ctx });
  if (ctx && typeof ctx.inject === 'function') {
    ctx.inject(['dshGo'], (inner) => registerDshGo(inner, service));
    ctx.inject(['tools'], (inner) => registerTool(inner, service));
  } else if (ctx) {
    if (ctx.dshGo) registerDshGo(ctx, service);
    registerTool(ctx, service);
  }
}

// Keep these exports discoverable for future MCP transports without starting one.
export { WEATHER_MCP_TOOLS, createWeatherMcpHandlers, createWeatherService };
