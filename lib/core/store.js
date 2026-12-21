import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const PROVIDER_IDS = Object.freeze(['open-meteo', 'qweather']);

export const DEFAULT_STATE = Object.freeze({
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

export function resolveStateDir(env = process.env) {
  if (env.DSH_WEATHER_STATE_DIR) return path.resolve(env.DSH_WEATHER_STATE_DIR);
  const home = env.DSH_HOME || path.join(os.homedir(), '.dsh');
  return path.join(path.resolve(home), 'weather-plugin');
}

function text(value, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function normalizeLocation(location) {
  if (!location || typeof location !== 'object') return null;
  const latitude = Number(location.latitude);
  const longitude = Number(location.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return {
    name: text(location.name, `${latitude.toFixed(2)},${longitude.toFixed(2)}`),
    latitude,
    longitude,
    country: text(location.country),
    admin1: text(location.admin1),
    admin2: text(location.admin2),
    timezone: text(location.timezone),
    source: text(location.source),
  };
}

function normalizeState(value) {
  const source = value && typeof value === 'object' ? value : {};
  const qweather = source.qweather && typeof source.qweather === 'object' ? source.qweather : {};
  return {
    version: 1,
    provider: PROVIDER_IDS.includes(source.provider) ? source.provider : DEFAULT_STATE.provider,
    language: source.language === 'en' ? 'en' : 'zh',
    location: normalizeLocation(source.location),
    qweather: {
      apiHost: text(qweather.apiHost),
      authType: qweather.authType === 'apikey' ? 'apikey' : 'jwt',
      keyId: text(qweather.keyId),
      projectId: text(qweather.projectId),
      developerId: text(qweather.developerId),
      publicKeyPem: text(qweather.publicKeyPem),
    },
  };
}

function writeFileAtomic(file, data, mode = 0o600) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmp, data, { mode });
  try {
    fs.chmodSync(tmp, mode);
  } catch {
    // Windows 不保证 POSIX 权限位；文件仍位于当前用户目录。
  }
  fs.renameSync(tmp, file);
  try {
    fs.chmodSync(file, mode);
  } catch {
    // 同上。
  }
}

export function createStateStore(dir) {
  const file = path.join(dir, 'state.json');
  return {
    file,
    read() {
      let raw;
      try {
        raw = fs.readFileSync(file, 'utf8');
      } catch (error) {
        if (error && error.code === 'ENOENT') return normalizeState(DEFAULT_STATE);
        throw new Error(`无法读取天气插件配置：${error?.message || error}`);
      }
      try {
        return normalizeState(JSON.parse(raw));
      } catch {
        // 配置损坏时不让整个插件不可用；下次保存会写回合法 JSON。
        return normalizeState(DEFAULT_STATE);
      }
    },
    write(value) {
      const next = normalizeState(value);
      writeFileAtomic(file, `${JSON.stringify(next, null, 2)}\n`, 0o600);
      return next;
    },
    update(mutator) {
      const current = this.read();
      const next = mutator(current);
      return this.write(next || current);
    },
  };
}

export function createSecretStore({ ctx, dir }) {
  const file = path.join(dir, 'secrets.json');
  const recordKey = 'local-weather/qweather';

  function credentialsService() {
    try {
      if (ctx && typeof ctx.get === 'function') return ctx.get('credentials');
    } catch {
      // 无凭据服务时退回本机文件。
    }
    try {
      return ctx?.credentials;
    } catch {
      return undefined;
    }
  }

  function normalizeSecrets(value) {
    const source = value && typeof value === 'object' ? value : {};
    return {
      apiKey: text(source.apiKey),
      privateKeyPem: text(source.privateKeyPem),
    };
  }

  function readLocal() {
    try {
      return normalizeSecrets(JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch (error) {
      if (error && error.code === 'ENOENT') return normalizeSecrets({});
      // 损坏的密钥文件当作未配置，避免把解析错误泄露到界面。
      return normalizeSecrets({});
    }
  }

  function writeLocalPatch(patch) {
    const next = normalizeSecrets({ ...readLocal(), ...patch });
    writeFileAtomic(file, `${JSON.stringify(next, null, 2)}\n`, 0o600);
    return next;
  }

  return {
    file,
    async read() {
      const credentials = credentialsService();
      if (credentials && typeof credentials.readRecord === 'function') {
        try {
          const record = await credentials.readRecord(recordKey);
          if (record && record.kind === 'grant' && record.payload && typeof record.payload === 'object') {
            return normalizeSecrets(record.payload);
          }
        } catch {
          // 读取凭据服务失败时回退本地文件。
        }
      }
      return readLocal();
    },
    async patch(patch) {
      const credentials = credentialsService();
      if (credentials && typeof credentials.modifyRecord === 'function') {
        try {
          await credentials.modifyRecord(recordKey, async (current) => {
            const previous = current && current.kind === 'grant' && current.payload && typeof current.payload === 'object'
              ? current.payload
              : {};
            return { kind: 'grant', payload: normalizeSecrets({ ...previous, ...patch }) };
          });
          return;
        } catch {
          // 凭据服务不可写时回退本地文件。
        }
      }
      writeLocalPatch(patch);
    },
  };
}
