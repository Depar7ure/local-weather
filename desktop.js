/**
 * DSH Desktop adaptation layer for local-weather.
 *
 * This module only exposes the existing core service to the desktop Client
 * through same-origin HTTP routes. The core query, provider, formatting and
 * storage modules in lib/core are not modified and the original dsh-go
 * registrations and weather_query tool stay where they are.
 */
import { createWeatherService } from './lib/core/service.js';
import { WeatherError } from './lib/core/errors.js';

export const name = 'local-weather-desktop';

const API_BASE = '/api/local-weather';
const MAX_BODY_BYTES = 32 * 1024;
const MAX_TEXT_LENGTH = 160;

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-length': Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

function statusForError(error) {
  if (!(error instanceof WeatherError)) return 500;
  switch (error.code) {
    case 'invalid-location':
    case 'invalid-provider':
    case 'location':
    case 'not-found':
    case 'qweather-config':
    case 'bad-request':
      return 400;
    case 'cancelled':
      return 408;
    case 'timeout':
      return 504;
    case 'network':
    case 'http':
    case 'bad-response':
      return 502;
    default:
      return 500;
  }
}

function errorPayload(error) {
  if (error instanceof WeatherError) {
    return { code: error.code || 'weather-error', message: error.message || '天气服务暂时不可用。' };
  }
  return { code: 'internal', message: '桌面天气适配层内部错误。' };
}

async function respond(res, work) {
  try {
    await work();
  } catch (error) {
    if (res.headersSent) {
      try { res.end(); } catch {}
      return;
    }
    if (!(error instanceof WeatherError)) {
      try { console.error('[local-weather-desktop]', error); } catch {}
    }
    const status = statusForError(error);
    sendJson(res, status, { ok: false, error: errorPayload(error) });
  }
}

function methodNotAllowed(res, allow) {
  sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: `Use ${allow}.` } }, { allow });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let size = 0;
    const chunks = [];
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        fail(new WeatherError('请求内容过大。', 'bad-request'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        const value = text ? JSON.parse(text) : {};
        resolve(value);
      } catch {
        reject(new WeatherError('请求内容不是有效的 JSON。', 'bad-request'));
      }
    });
    req.on('error', (error) => fail(error));
  });
}

function cleanText(value, max = MAX_TEXT_LENGTH) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

function publicPlace(location) {
  if (!location) return null;
  return {
    name: location.name,
    latitude: location.latitude,
    longitude: location.longitude,
    country: location.country,
    admin1: location.admin1,
    admin2: location.admin2,
    timezone: location.timezone,
    source: location.source,
  };
}

/**
 * The Client only receives the fields it renders. QWeather keys, private keys
 * and the public-key PEM never cross these routes.
 */
async function publicState(service) {
  const snapshot = service.snapshot();
  let configured = false;
  try {
    const status = await service.status();
    configured = Boolean(status.qweather?.configured);
  } catch {
    // A credentials-service read failure only means the source is not ready;
    // it must not break the default Open-Meteo page.
  }
  return {
    provider: snapshot.provider,
    location: publicPlace(snapshot.location),
    qweather: { configured },
  };
}

/**
 * Editable QWeather settings for the desktop configuration page. Only public
 * metadata and presence flags cross the boundary; the API key and JWT private
 * key are never read back into the response.
 */
async function publicSettings(service) {
  const status = await service.status();
  const q = status.qweather || {};
  return {
    provider: status.provider,
    apiHost: q.apiHost || '',
    authType: q.authType === 'apikey' ? 'apikey' : 'jwt',
    keyId: q.keyId || '',
    projectId: q.projectId || '',
    developerId: q.developerId || '',
    publicKeyPem: q.publicKeyPem || '',
    hasApiKey: Boolean(q.hasApiKey),
    hasPrivateKey: Boolean(q.hasPrivateKey),
    configured: Boolean(q.configured),
  };
}

async function settingsPayload(service) {
  return {
    ok: true,
    settings: await publicSettings(service),
    state: await publicState(service),
  };
}

function draftSettings(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new WeatherError('设置内容无效。', 'bad-request');
  }
  const patch = {};
  for (const key of ['apiHost', 'authType', 'keyId', 'projectId', 'developerId']) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== 'string') {
      throw new WeatherError(`设置字段 ${key} 格式无效。`, 'bad-request');
    }
    if (key === 'authType') {
      const value = body[key].trim().toLowerCase();
      if (value !== 'jwt' && value !== 'apikey') {
        throw new WeatherError('认证方式无效。', 'bad-request');
      }
      patch.authType = value;
    } else {
      patch[key] = cleanText(body[key], key === 'apiHost' ? 253 : 100);
    }
  }
  if (!Object.keys(patch).length) {
    throw new WeatherError('没有可保存的设置。', 'bad-request');
  }
  return patch;
}

function normalizeIncomingPlace(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new WeatherError('地点信息无效。', 'invalid-location');
  }
  const latitude = Number(raw.latitude);
  const longitude = Number(raw.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new WeatherError('地点信息无效，缺少经纬度。', 'invalid-location');
  }
  return {
    name: cleanText(raw.name, 120),
    latitude,
    longitude,
    country: cleanText(raw.country),
    admin1: cleanText(raw.admin1),
    admin2: cleanText(raw.admin2),
    timezone: cleanText(raw.timezone, 80),
  };
}

function publicSearchPlaces(places) {
  if (!Array.isArray(places)) return [];
  return places.slice(0, 12).map((place) => ({
    name: place.name || '',
    latitude: place.latitude,
    longitude: place.longitude,
    country: place.country || '',
    admin1: place.admin1 || '',
    admin2: place.admin2 || '',
    timezone: place.timezone || '',
  }));
}

/** Build the same-origin routes consumed by the desktop Client bundle. */
export function createDesktopRoutes(service) {
  const stateRoute = {
    kind: 'exact',
    path: `${API_BASE}/state`,
    auth: 'required',
    handler: (req, res) => {
      if (req.method !== 'GET') return methodNotAllowed(res, 'GET');
      return respond(res, async () => {
        sendJson(res, 200, { ok: true, state: await publicState(service) });
      });
    },
  };

  const weatherRoute = {
    kind: 'exact',
    path: `${API_BASE}/weather`,
    auth: 'required',
    handler: (req, res) => {
      if (req.method !== 'GET') return methodNotAllowed(res, 'GET');
      return respond(res, async () => {
        const url = new URL(req.url || '/', 'http://127.0.0.1');
        const rawDays = Number(url.searchParams.get('days') ?? '3');
        const days = Number.isFinite(rawDays) ? Math.max(1, Math.min(7, Math.trunc(rawDays))) : 3;
        const language = url.searchParams.get('language') === 'en' ? 'en' : 'zh';
        const weather = await service.getWeather({ days, language });
        sendJson(res, 200, { ok: true, weather });
      });
    },
  };

  const searchRoute = {
    kind: 'exact',
    path: `${API_BASE}/search`,
    auth: 'required',
    handler: (req, res) => {
      if (req.method !== 'GET') return methodNotAllowed(res, 'GET');
      return respond(res, async () => {
        const url = new URL(req.url || '/', 'http://127.0.0.1');
        const query = cleanText(url.searchParams.get('q') || '', 80);
        if (!query) throw new WeatherError('请输入城市名称。', 'invalid-location');
        const language = url.searchParams.get('language') === 'en' ? 'en' : 'zh';
        const provider = service.snapshot().provider;
        const places = await service.searchPlaces(query, { provider, language });
        sendJson(res, 200, { ok: true, places: publicSearchPlaces(places) });
      });
    },
  };

  const locationRoute = {
    kind: 'exact',
    path: `${API_BASE}/location`,
    auth: 'required',
    handler: (req, res) => {
      if (req.method !== 'POST') return methodNotAllowed(res, 'POST');
      return respond(res, async () => {
        const body = await readJsonBody(req);
        const place = normalizeIncomingPlace(body?.place);
        const provider = service.snapshot().provider;
        service.setLocation(place, provider);
        sendJson(res, 200, { ok: true, state: await publicState(service) });
      });
    },
  };

  const settingsRoute = {
    kind: 'exact',
    path: `${API_BASE}/settings`,
    auth: 'required',
    handler: (req, res) => {
      if (req.method === 'GET') {
        return respond(res, async () => {
          sendJson(res, 200, await settingsPayload(service));
        });
      }
      if (req.method === 'POST') {
        return respond(res, async () => {
          const body = await readJsonBody(req);
          service.saveQWeatherSettings(draftSettings(body));
          sendJson(res, 200, await settingsPayload(service));
        });
      }
      return methodNotAllowed(res, 'GET, POST');
    },
  };

  const providerRoute = {
    kind: 'exact',
    path: `${API_BASE}/provider`,
    auth: 'required',
    handler: (req, res) => {
      if (req.method !== 'POST') return methodNotAllowed(res, 'POST');
      return respond(res, async () => {
        const body = await readJsonBody(req);
        if (body?.provider !== 'open-meteo' && body?.provider !== 'qweather') {
          throw new WeatherError('不支持的数据源。', 'invalid-provider');
        }
        service.setProvider(body.provider);
        sendJson(res, 200, await settingsPayload(service));
      });
    },
  };

  const keyPairRoute = {
    kind: 'exact',
    path: `${API_BASE}/qweather/key-pair`,
    auth: 'required',
    handler: (req, res) => {
      if (req.method !== 'POST') return methodNotAllowed(res, 'POST');
      return respond(res, async () => {
        await service.generateQWeatherKey();
        sendJson(res, 200, await settingsPayload(service));
      });
    },
  };

  const apiKeyRoute = {
    kind: 'exact',
    path: `${API_BASE}/qweather/api-key`,
    auth: 'required',
    handler: (req, res) => {
      if (req.method !== 'POST') return methodNotAllowed(res, 'POST');
      return respond(res, async () => {
        const body = await readJsonBody(req);
        const apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
        if (!apiKey) throw new WeatherError('API KEY 不能为空。', 'bad-request');
        if (apiKey.length > 1024) throw new WeatherError('API KEY 过长。', 'bad-request');
        await service.saveQWeatherSecrets({ apiKey });
        sendJson(res, 200, await settingsPayload(service));
      });
    },
  };

  const verifyRoute = {
    kind: 'exact',
    path: `${API_BASE}/qweather/verify`,
    auth: 'required',
    handler: (req, res) => {
      if (req.method !== 'POST') return methodNotAllowed(res, 'POST');
      return respond(res, async () => {
        const result = await service.verifyQWeather({});
        const payload = await settingsPayload(service);
        sendJson(res, 200, { ...payload, place: result?.place || '' });
      });
    },
  };

  const clearRoute = {
    kind: 'exact',
    path: `${API_BASE}/qweather/clear`,
    auth: 'required',
    handler: (req, res) => {
      if (req.method !== 'POST') return methodNotAllowed(res, 'POST');
      return respond(res, async () => {
        await service.clearQWeatherSecrets();
        let payload = await settingsPayload(service);
        let switchedToOpenMeteo = false;
        if (payload.settings.provider === 'qweather' && !payload.settings.configured) {
          service.setProvider('open-meteo');
          payload = await settingsPayload(service);
          switchedToOpenMeteo = true;
        }
        sendJson(res, 200, { ...payload, switchedToOpenMeteo });
      });
    },
  };

  return [
    stateRoute,
    weatherRoute,
    searchRoute,
    locationRoute,
    settingsRoute,
    providerRoute,
    keyPairRoute,
    apiKeyRoute,
    verifyRoute,
    clearRoute,
  ];
}

export function apply(ctx) {
  const service = createWeatherService({ ctx });

  const mount = (inner) => {
    const routes = createDesktopRoutes(service);
    inner.effect(() => {
      const disposers = [];
      try {
        for (const route of routes) disposers.push(inner.webServer.register(route));
      } catch (error) {
        for (const dispose of disposers.reverse()) {
          try { dispose(); } catch {}
        }
        throw error;
      }
      return () => {
        for (const dispose of disposers.reverse()) {
          try { dispose(); } catch {}
        }
      };
    }, 'local-weather-desktop: routes');
  };

  if (ctx && typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], mount);
  } else if (ctx && ctx.webServer) {
    mount(ctx);
  }
}
