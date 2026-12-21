import crypto from 'node:crypto';
import { WeatherError } from './errors.js';
import {
  compassFromDegree,
  providerLabel,
  wmoCodeText,
} from './format.js';

function withTimeout(signal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  if (timer.unref) timer.unref();
  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', forwardAbort, { once: true });
  }
  return {
    signal: controller.signal,
    wasTimedOut: () => timedOut,
    cleanup() {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', forwardAbort);
    },
  };
}

async function requestJson(url, options = {}) {
  const {
    headers = {},
    signal,
    fetchImpl = globalThis.fetch,
    timeoutMs = 15000,
  } = options;
  if (typeof fetchImpl !== 'function') throw new WeatherError('当前运行环境没有可用的 fetch。', 'no-fetch');
  const timeout = withTimeout(signal, timeoutMs);
  let response;
  try {
    response = await fetchImpl(url, { headers: { Accept: 'application/json', ...headers }, signal: timeout.signal });
  } catch (error) {
    if (signal?.aborted) throw new WeatherError('请求已取消。', 'cancelled');
    if (timeout.wasTimedOut()) throw new WeatherError('天气服务响应超时，请稍后再试。', 'timeout');
    throw new WeatherError(`网络请求失败：${error?.message || error}`, 'network');
  } finally {
    timeout.cleanup();
  }

  let body;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  if (!response.ok) {
    const qweather = body && body.error;
    const reason = qweather?.title || qweather?.detail || body?.reason || body?.error || response.statusText;
    let hint = '';
    if (response.status === 401) hint = ' 请检查 API Host、凭据和系统时间；JWT 的 kid / iss / sub 必须与和风控制台一致。';
    else if (response.status === 403) hint = ' 常见原因是 API Host 填错、额度不足或安全限制。';
    else if (response.status === 429) hint = ' 请求过快或错误过多，请稍后再试。';
    throw new WeatherError(
      `天气服务返回 HTTP ${response.status}: ${typeof reason === 'string' ? reason : '请求失败'}${hint}`,
      'http',
      { status: response.status, detail: body },
    );
  }
  if (!body || typeof body !== 'object') throw new WeatherError('天气服务返回了无法解析的数据。', 'bad-response');
  return body;
}

function normalizeOpenMeteoPlace(result) {
  return {
    name: result.name || '',
    latitude: Number(result.latitude),
    longitude: Number(result.longitude),
    country: result.country || '',
    admin1: result.admin1 || '',
    admin2: result.admin2 || '',
    timezone: result.timezone || '',
    id: result.id === undefined ? '' : String(result.id),
  };
}

export async function openMeteoSearch(query, options = {}) {
  const { language = 'zh', signal, fetchImpl } = options;
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', String(query || '').trim());
  url.searchParams.set('count', '5');
  url.searchParams.set('language', language === 'en' ? 'en' : 'zh');
  url.searchParams.set('format', 'json');
  const data = await requestJson(url, { signal, fetchImpl });
  return Array.isArray(data.results) ? data.results.map(normalizeOpenMeteoPlace) : [];
}

export async function openMeteoWeather(place, options = {}) {
  const { days = 3, language = 'zh', signal, fetchImpl } = options;
  const latitude = Number(place?.latitude);
  const longitude = Number(place?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new WeatherError('缺少有效的经纬度。', 'invalid-location');
  }
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', String(latitude));
  url.searchParams.set('longitude', String(longitude));
  url.searchParams.set('current', [
    'temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'weather_code',
    'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'precipitation', 'pressure_msl',
  ].join(','));
  url.searchParams.set('daily', [
    'weather_code', 'temperature_2m_max', 'temperature_2m_min',
    'precipitation_probability_max', 'wind_speed_10m_max', 'wind_direction_10m_dominant',
  ].join(','));
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', String(days));
  url.searchParams.set('wind_speed_unit', 'ms');
  const data = await requestJson(url, { signal, fetchImpl });
  const current = data.current || {};
  const units = data.current_units || {};
  const daily = data.daily || {};
  const dailyUnits = data.daily_units || {};
  const dailyTimes = Array.isArray(daily.time) ? daily.time : [];

  return {
    provider: 'open-meteo',
    providerName: providerLabel('open-meteo', language),
    language,
    place: {
      ...place,
      latitude,
      longitude,
      timezone: data.timezone || place?.timezone || '',
    },
    current: {
      time: current.time || '',
      condition: wmoCodeText(current.weather_code, language),
      temperature: { value: current.temperature_2m, unit: units.temperature_2m || '°C' },
      apparentTemperature: { value: current.apparent_temperature, unit: units.apparent_temperature || '°C' },
      humidity: current.relative_humidity_2m,
      windSpeed: { value: current.wind_speed_10m, unit: units.wind_speed_10m || 'm/s' },
      windDegree: current.wind_direction_10m,
      windCompass: compassFromDegree(current.wind_direction_10m),
      windGust: { value: current.wind_gusts_10m, unit: units.wind_gusts_10m || 'm/s' },
      precipitation: { value: current.precipitation, unit: units.precipitation || 'mm' },
      pressure: { value: current.pressure_msl, unit: units.pressure_msl || 'hPa' },
    },
    daily: dailyTimes.map((date, index) => ({
      date,
      condition: wmoCodeText(daily.weather_code?.[index], language),
      conditionNight: '',
      tempMax: { value: daily.temperature_2m_max?.[index], unit: dailyUnits.temperature_2m_max || '°C' },
      tempMin: { value: daily.temperature_2m_min?.[index], unit: dailyUnits.temperature_2m_min || '°C' },
      precipitationProbability: daily.precipitation_probability_max?.[index],
      windSpeedMax: { value: daily.wind_speed_10m_max?.[index], unit: dailyUnits.wind_speed_10m_max || 'm/s' },
      windDegree: daily.wind_direction_10m_dominant?.[index],
      windCompass: compassFromDegree(daily.wind_direction_10m_dominant?.[index]),
    })),
    attribution: {
      text: language === 'en' ? 'Weather data by Open-Meteo.com (CC BY 4.0)' : '天气数据来自 Open-Meteo.com（CC BY 4.0）',
      urls: ['https://open-meteo.com/', 'https://creativecommons.org/licenses/by/4.0/'],
    },
  };
}

function base64url(value) {
  return Buffer.from(value).toString('base64url');
}

export function createQWeatherJwt(config, nowMs = Date.now()) {
  const keyId = String(config?.keyId || '').trim();
  const projectId = String(config?.projectId || '').trim();
  const developerId = String(config?.developerId || '').trim();
  const pem = String(config?.privateKeyPem || '').replace(/\\n/g, '\n').trim();
  if (!keyId || !projectId || !developerId || !pem) {
    throw new WeatherError('和风天气 JWT 配置不完整：需要凭据 ID、项目 ID、开发者 ID 和 Ed25519 私钥。', 'qweather-config');
  }
  let key;
  try {
    key = crypto.createPrivateKey(pem);
  } catch (error) {
    throw new WeatherError(`和风天气 JWT 私钥无法解析：${error?.message || error}`, 'qweather-config');
  }
  const now = Math.floor(nowMs / 1000);
  const header = base64url(JSON.stringify({ alg: 'EdDSA', kid: keyId }));
  const payload = base64url(JSON.stringify({
    iss: developerId,
    sub: projectId,
    iat: now - 30,
    exp: now + 900,
  }));
  const data = `${header}.${payload}`;
  let signature;
  try {
    signature = crypto.sign(null, Buffer.from(data), key);
  } catch (error) {
    throw new WeatherError(`和风天气 JWT 签名失败：${error?.message || error}`, 'qweather-config');
  }
  return `${data}.${signature.toString('base64url')}`;
}

export function normalizeQWeatherHost(raw) {
  let value = String(raw || '').trim().replace(/\/+$/, '');
  if (!value) throw new WeatherError('尚未配置和风天气 API Host，请到插件「天气数据源」中设置。', 'qweather-config');
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new WeatherError('和风天气 API Host 格式不正确。', 'qweather-config');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new WeatherError('和风天气 API Host 必须使用 HTTPS。', 'qweather-config');
  }
  if (url.pathname !== '/' && url.pathname !== '') {
    throw new WeatherError('API Host 只应填写域名，例如 abcxyz.qweatherapi.com，不要带路径。', 'qweather-config');
  }
  return url.origin;
}

function qweatherHeaders(config, nowMs) {
  const authType = config?.authType === 'apikey' ? 'apikey' : 'jwt';
  if (authType === 'apikey') {
    const apiKey = String(config?.apiKey || '').trim();
    if (!apiKey) throw new WeatherError('尚未配置和风天气 API KEY。', 'qweather-config');
    return { 'X-QW-Api-Key': apiKey };
  }
  return { Authorization: `Bearer ${createQWeatherJwt(config, nowMs)}` };
}

async function qweatherRequest(config, pathAndQuery, options = {}) {
  const { language = 'zh', signal, fetchImpl, nowMs = Date.now() } = options;
  const origin = normalizeQWeatherHost(config?.host);
  const url = new URL(pathAndQuery, origin);
  url.searchParams.set('lang', language === 'en' ? 'en' : 'zh');
  return requestJson(url, {
    headers: qweatherHeaders(config, nowMs),
    signal,
    fetchImpl,
  });
}

export async function qweatherSearch(query, options = {}) {
  const { config, language = 'zh', signal, fetchImpl, nowMs } = options;
  const url = new URL('/geo/v2/city/lookup', 'https://placeholder.invalid');
  url.searchParams.set('location', String(query || '').trim());
  const data = await qweatherRequest(config, `${url.pathname}${url.search}`, { language, signal, fetchImpl, nowMs });
  return Array.isArray(data.location) ? data.location.map((item) => ({
    name: item.name || '',
    latitude: Number(item.lat),
    longitude: Number(item.lon),
    country: item.country || '',
    admin1: item.adm1 || '',
    admin2: item.adm2 || '',
    timezone: item.tz || '',
    id: item.id === undefined ? '' : String(item.id),
  })) : [];
}

export async function qweatherWeather(place, options = {}) {
  const {
    config,
    days = 3,
    language = 'zh',
    signal,
    fetchImpl,
    nowMs = Date.now(),
  } = options;
  const latitude = Number(place?.latitude);
  const longitude = Number(place?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new WeatherError('缺少有效的经纬度。', 'invalid-location');
  }
  const lat = Number(latitude.toFixed(2));
  const lon = Number(longitude.toFixed(2));
  const query = `localTime=true`;
  const [currentData, dailyData] = await Promise.all([
    qweatherRequest(config, `/weather/v1/current/${lat}/${lon}?${query}`, { language, signal, fetchImpl, nowMs }),
    qweatherRequest(config, `/weather/v1/daily/${lat}/${lon}?days=${days}&${query}`, { language, signal, fetchImpl, nowMs }),
  ]);
  const wind = currentData.wind || {};
  const current = {
    time: currentData.validTime || '',
    condition: currentData.condition?.text || '',
    temperature: {
      value: currentData.temperature?.value,
      unit: currentData.temperature?.unit || '°C',
    },
    apparentTemperature: {
      value: currentData.feelsLike?.value,
      unit: currentData.feelsLike?.unit || '°C',
    },
    humidity: typeof currentData.humidity === 'number' ? currentData.humidity * 100 : undefined,
    windSpeed: { value: wind.speed?.value, unit: wind.speed?.unit || 'm/s' },
    windDegree: wind.direction?.degree,
    windCompass: wind.direction?.compass,
    windScale: wind.scale,
    windGust: { value: currentData.windGust?.value, unit: currentData.windGust?.unit || 'm/s' },
    precipitation: {
      value: currentData.precipitation?.amount?.value,
      unit: currentData.precipitation?.amount?.unit || 'mm',
    },
    pressure: {
      value: currentData.pressure?.value,
      unit: currentData.pressure?.unit || 'hPa',
    },
    visibility: {
      value: currentData.visibility?.value,
      unit: currentData.visibility?.unit || 'm',
    },
    uvIndex: currentData.uvIndex,
    cloudCover: typeof currentData.cloudCover === 'number' ? currentData.cloudCover * 100 : undefined,
  };
  const dayList = Array.isArray(dailyData.days) ? dailyData.days : [];
  const attributionUrls = [];
  for (const response of [currentData, dailyData]) {
    for (const url of response.metadata?.attributions || []) attributionUrls.push(url);
  }
  return {
    provider: 'qweather',
    providerName: providerLabel('qweather', language),
    language,
    place: {
      ...place,
      latitude,
      longitude,
      timezone: place?.timezone || '',
    },
    current,
    daily: dayList.map((day) => ({
      date: String(day.forecastStartTime || '').slice(0, 10),
      condition: day.daytime?.condition?.text || '',
      conditionNight: day.nighttime?.condition?.text || '',
      tempMax: {
        value: day.temperatureMax?.value,
        unit: day.temperatureMax?.unit || '°C',
      },
      tempMin: {
        value: day.temperatureMin?.value,
        unit: day.temperatureMin?.unit || '°C',
      },
      precipitationProbability: typeof day.daytime?.precipitation?.probability === 'number'
        ? day.daytime.precipitation.probability * 100
        : undefined,
      windSpeedMax: {
        value: day.daytime?.wind?.speed?.value,
        unit: day.daytime?.wind?.speed?.unit || 'm/s',
      },
      windDegree: day.daytime?.wind?.direction?.degree,
      windCompass: day.daytime?.wind?.direction?.compass,
    })),
    attribution: {
      text: language === 'en' ? 'Weather data by QWeather' : '天气数据由和风天气提供',
      urls: [...new Set(attributionUrls)],
    },
  };
}
