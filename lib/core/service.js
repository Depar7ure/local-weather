import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  PROVIDER_IDS,
  createSecretStore,
  createStateStore,
  resolveStateDir,
} from './store.js';
import { WeatherError } from './errors.js';
import {
  normalizeQWeatherHost,
  openMeteoSearch,
  openMeteoWeather,
  qweatherSearch,
  qweatherWeather,
} from './providers.js';
import { providerLabel } from './format.js';

function stringOrEmpty(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validNumber(value, min, max) {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

function normalizePlace(place, provider) {
  if (!place || typeof place !== 'object') return null;
  const latitude = validNumber(place.latitude, -90, 90);
  const longitude = validNumber(place.longitude, -180, 180);
  if (latitude === null || longitude === null) return null;
  return {
    name: stringOrEmpty(place.name) || `${latitude.toFixed(2)},${longitude.toFixed(2)}`,
    latitude,
    longitude,
    country: stringOrEmpty(place.country),
    admin1: stringOrEmpty(place.admin1),
    admin2: stringOrEmpty(place.admin2),
    timezone: stringOrEmpty(place.timezone),
    source: stringOrEmpty(place.source) || provider || '',
  };
}

function clampInt(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isInteger(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizeAuthType(value) {
  return /^api[-_ ]?key$/i.test(String(value || '')) ? 'apikey' : 'jwt';
}

export function createWeatherService(options = {}) {
  const env = options.env || process.env;
  const now = options.now || (() => Date.now());
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const stateDir = options.stateDir || resolveStateDir(env);
  const stateStore = createStateStore(stateDir);
  const secretStore = createSecretStore({ ctx: options.ctx, dir: stateDir });

  async function qweatherConfig() {
    const state = stateStore.read();
    const q = state.qweather;
    const secrets = await secretStore.read();
    const authType = normalizeAuthType(env.QWEATHER_AUTH_TYPE || q.authType);
    let privateKeyPem = env.QWEATHER_PRIVATE_KEY || secrets.privateKeyPem;
    if (!privateKeyPem && env.QWEATHER_PRIVATE_KEY_PATH) {
      try {
        privateKeyPem = fs.readFileSync(env.QWEATHER_PRIVATE_KEY_PATH, 'utf8');
      } catch (error) {
        throw new WeatherError(`无法读取 QWEATHER_PRIVATE_KEY_PATH 指定的私钥文件：${error?.message || error}`, 'qweather-config');
      }
    }
    return {
      host: stringOrEmpty(env.QWEATHER_API_HOST) || q.apiHost,
      authType,
      keyId: stringOrEmpty(env.QWEATHER_KEY_ID) || q.keyId,
      projectId: stringOrEmpty(env.QWEATHER_PROJECT_ID) || q.projectId,
      developerId: stringOrEmpty(env.QWEATHER_DEVELOPER_ID) || q.developerId,
      apiKey: stringOrEmpty(env.QWEATHER_API_KEY) || secrets.apiKey,
      privateKeyPem,
    };
  }

  function activeProvider(provider) {
    const state = stateStore.read();
    const fallback = PROVIDER_IDS.includes(env.WEATHER_PROVIDER) ? env.WEATHER_PROVIDER : state.provider;
    const requested = provider === undefined ? String(fallback) : String(provider);
    if (!PROVIDER_IDS.includes(requested)) {
      throw new WeatherError(`不支持的数据源：${requested || '(空)'}。可选 open-meteo 或 qweather。`, 'invalid-provider');
    }
    return requested;
  }

  async function search(provider, query, language, signal) {
    if (provider === 'open-meteo') {
      return openMeteoSearch(query, { language, signal, fetchImpl });
    }
    const config = await qweatherConfig();
    return qweatherSearch(query, { config, language, signal, fetchImpl, nowMs: now() });
  }

  return {
    stateDir,
    stateFile: stateStore.file,
    snapshot() {
      const state = stateStore.read();
      const provider = PROVIDER_IDS.includes(env.WEATHER_PROVIDER)
        ? env.WEATHER_PROVIDER
        : state.provider;
      return {
        provider,
        providerName: providerLabel(provider, state.language),
        language: state.language,
        location: state.location,
        qweather: { ...state.qweather },
      };
    },
    async status() {
      const state = stateStore.read();
      const secrets = await secretStore.read();
      const authType = normalizeAuthType(env.QWEATHER_AUTH_TYPE || state.qweather.authType);
      const apiHost = stringOrEmpty(env.QWEATHER_API_HOST) || state.qweather.apiHost;
      const keyId = stringOrEmpty(env.QWEATHER_KEY_ID) || state.qweather.keyId;
      const projectId = stringOrEmpty(env.QWEATHER_PROJECT_ID) || state.qweather.projectId;
      const developerId = stringOrEmpty(env.QWEATHER_DEVELOPER_ID) || state.qweather.developerId;
      const hasApiKey = Boolean(env.QWEATHER_API_KEY || secrets.apiKey);
      const hasPrivateKey = Boolean(
        env.QWEATHER_PRIVATE_KEY || env.QWEATHER_PRIVATE_KEY_PATH || secrets.privateKeyPem,
      );
      const configured = Boolean(apiHost) && (authType === 'apikey'
        ? hasApiKey
        : Boolean(keyId && projectId && developerId && hasPrivateKey));
      return {
        ...this.snapshot(),
        qweather: {
          ...state.qweather,
          apiHost,
          authType,
          keyId,
          projectId,
          developerId,
          hasApiKey,
          hasPrivateKey,
          configured,
        },
      };
    },
    setProvider(provider) {
      const next = activeProvider(provider);
      stateStore.update((state) => ({ ...state, provider: next }));
      return this.snapshot();
    },
    setLanguage(language) {
      const next = String(language || '').toLowerCase().startsWith('en') ? 'en' : 'zh';
      stateStore.update((state) => ({ ...state, language: next }));
      return this.snapshot();
    },
    setLocation(place, provider) {
      const next = normalizePlace(place, provider);
      if (!next) throw new WeatherError('地点信息无效，缺少经纬度。', 'invalid-location');
      stateStore.update((state) => ({ ...state, location: next }));
      return this.snapshot();
    },
    saveQWeatherSettings(patch = {}) {
      const next = { ...patch };
      if (next.apiHost !== undefined) {
        const host = stringOrEmpty(next.apiHost);
        if (host) normalizeQWeatherHost(host);
        next.apiHost = host;
      }
      if (next.authType !== undefined) next.authType = normalizeAuthType(next.authType);
      for (const key of ['keyId', 'projectId', 'developerId']) {
        if (next[key] !== undefined) next[key] = stringOrEmpty(next[key]);
      }
      stateStore.update((state) => ({
        ...state,
        qweather: { ...state.qweather, ...next },
      }));
      return this.snapshot();
    },
    async saveQWeatherSecrets(patch = {}) {
      const next = {};
      if (patch.apiKey !== undefined) next.apiKey = stringOrEmpty(patch.apiKey);
      if (patch.privateKeyPem !== undefined) next.privateKeyPem = String(patch.privateKeyPem || '');
      if (!Object.keys(next).length) return;
      await secretStore.patch(next);
    },
    async generateQWeatherKey() {
      const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
      const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' });
      const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
      await secretStore.patch({ privateKeyPem });
      stateStore.update((state) => ({
        ...state,
        qweather: { ...state.qweather, publicKeyPem },
      }));
      return publicKeyPem;
    },
    async clearQWeatherSecrets() {
      await secretStore.patch({ apiKey: '', privateKeyPem: '' });
      stateStore.update((state) => ({
        ...state,
        qweather: { ...state.qweather, publicKeyPem: '' },
      }));
    },
    async searchPlaces(query, args = {}) {
      const text = stringOrEmpty(query);
      if (!text) throw new WeatherError('请输入城市名称。', 'invalid-location');
      const provider = activeProvider(args.provider);
      const language = args.language || stateStore.read().language;
      const places = await search(provider, text, language, args.signal);
      return places.map((place) => ({ ...place, source: provider }));
    },
    async getWeather(args = {}) {
      const state = stateStore.read();
      const provider = activeProvider(args.provider);
      const language = args.language || state.language;
      const days = clampInt(args.days, 3, 1, 7);
      const latitude = args.latitude === undefined ? null : validNumber(args.latitude, -90, 90);
      const longitude = args.longitude === undefined ? null : validNumber(args.longitude, -180, 180);
      if ((args.latitude !== undefined && latitude === null) || (args.longitude !== undefined && longitude === null)) {
        throw new WeatherError('经纬度超出范围。', 'invalid-location');
      }
      let place;
      if (latitude !== null && longitude !== null) {
        place = normalizePlace({
          name: typeof args.location === 'string' ? args.location : '',
          latitude,
          longitude,
          source: provider,
        }, provider);
      } else if (args.location && typeof args.location === 'object') {
        place = normalizePlace(args.location, provider);
      } else {
        const query = stringOrEmpty(args.location);
        if (query) {
          const places = await this.searchPlaces(query, { provider, language, signal: args.signal });
          if (!places.length) throw new WeatherError(`找不到这个城市：${query}。可以换一个名称再试。`, 'not-found');
          place = places[0];
        } else if (state.location) {
          place = normalizePlace(state.location, provider);
        }
      }
      if (!place) throw new WeatherError('请指定城市，或先在手机插件里选择一个城市。', 'location');

      if (provider === 'qweather' && place.source !== 'qweather' && place.name && args.latitude === undefined && args.longitude === undefined) {
        // 坐标体系不同（中国境内 GCJ-02）：切换数据源后用同一城市名重新解析更稳妥。
        try {
          const places = await search('qweather', place.name, language, args.signal);
          if (places.length) place = { ...places[0], source: 'qweather' };
        } catch {
          // 重新解析失败时仍用已保存的坐标，让后续请求给出具体错误。
        }
      }

      if (provider === 'open-meteo') {
        return openMeteoWeather(place, { days, language, signal: args.signal, fetchImpl });
      }
      const config = await qweatherConfig();
      return qweatherWeather(place, { config, days, language, signal: args.signal, fetchImpl, nowMs: now() });
    },
    async verifyQWeather(args = {}) {
      const config = await qweatherConfig();
      const state = stateStore.read();
      let place = state.location && state.location.source === 'qweather' ? state.location : null;
      if (!place) {
        const places = await qweatherSearch('beijing', {
          config,
          language: 'zh',
          signal: args.signal,
          fetchImpl,
          nowMs: now(),
        });
        if (!places.length) throw new WeatherError('和风天气城市搜索没有返回结果。', 'qweather-verify');
        place = { ...places[0], source: 'qweather' };
      }
      await qweatherWeather(place, {
        config,
        days: 1,
        language: 'zh',
        signal: args.signal,
        fetchImpl,
        nowMs: now(),
      });
      return { ok: true, place: place.name || '北京' };
    },
    async clearState() {
      stateStore.write({
        version: 1,
        provider: 'open-meteo',
        language: 'zh',
        location: null,
        qweather: {
          apiHost: '',
          authType: 'jwt',
          keyId: '',
          projectId: '',
          developerId: '',
          publicKeyPem: '',
        },
      });
      await secretStore.patch({ apiKey: '', privateKeyPem: '' });
    },
  };
}
