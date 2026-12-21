const WMO_TEXT = {
  0: ['晴', 'Clear sky'],
  1: ['大部晴朗', 'Mainly clear'],
  2: ['多云', 'Partly cloudy'],
  3: ['阴', 'Overcast'],
  45: ['雾', 'Fog'],
  48: ['雾凇', 'Depositing rime fog'],
  51: ['小毛毛雨', 'Light drizzle'],
  53: ['毛毛雨', 'Moderate drizzle'],
  55: ['大毛毛雨', 'Dense drizzle'],
  56: ['冻毛毛雨', 'Light freezing drizzle'],
  57: ['强冻毛毛雨', 'Dense freezing drizzle'],
  61: ['小雨', 'Slight rain'],
  63: ['中雨', 'Moderate rain'],
  65: ['大雨', 'Heavy rain'],
  66: ['冻雨', 'Light freezing rain'],
  67: ['强冻雨', 'Heavy freezing rain'],
  71: ['小雪', 'Slight snow'],
  73: ['中雪', 'Moderate snow'],
  75: ['大雪', 'Heavy snow'],
  77: ['雪粒', 'Snow grains'],
  80: ['小阵雨', 'Slight rain showers'],
  81: ['阵雨', 'Moderate rain showers'],
  82: ['强阵雨', 'Violent rain showers'],
  85: ['小阵雪', 'Slight snow showers'],
  86: ['大阵雪', 'Heavy snow showers'],
  95: ['雷暴', 'Thunderstorm'],
  96: ['雷暴伴小冰雹', 'Thunderstorm with slight hail'],
  99: ['雷暴伴大冰雹', 'Thunderstorm with heavy hail'],
};

const COMPASS = {
  n: ['北', 'N'],
  nne: ['北东北', 'NNE'],
  ne: ['东北', 'NE'],
  ene: ['东东北', 'ENE'],
  e: ['东', 'E'],
  ese: ['东东南', 'ESE'],
  se: ['东南', 'SE'],
  sse: ['南东南', 'SSE'],
  s: ['南', 'S'],
  ssw: ['南西南', 'SSW'],
  sw: ['西南', 'SW'],
  wsw: ['西西南', 'WSW'],
  w: ['西', 'W'],
  wnw: ['西西北', 'WNW'],
  nw: ['西北', 'NW'],
  nnw: ['北西北', 'NNW'],
  vrb: ['不定', 'Variable'],
  none: ['无', 'None'],
};

export function isEnglish(language) {
  return String(language || '').toLowerCase().startsWith('en');
}

export function providerLabel(provider, language = 'zh') {
  const en = isEnglish(language);
  if (provider === 'qweather') return en ? 'QWeather' : '和风天气';
  return 'Open-Meteo';
}

export function wmoCodeText(code, language = 'zh') {
  const pair = WMO_TEXT[Number(code)];
  if (!pair) return isEnglish(language) ? 'Unknown' : '未知';
  return isEnglish(language) ? pair[1] : pair[0];
}

export function compassText(compass, language = 'zh') {
  const pair = COMPASS[String(compass || '').toLowerCase()];
  if (!pair) return compass ? String(compass) : '-';
  return isEnglish(language) ? pair[1] : pair[0];
}

export function compassFromDegree(degree) {
  const n = Number(degree);
  if (!Number.isFinite(n)) return '';
  const words = ['n', 'nne', 'ne', 'ene', 'e', 'ese', 'se', 'sse', 's', 'ssw', 'sw', 'wsw', 'w', 'wnw', 'nw', 'nnw'];
  return words[Math.round((((n % 360) + 360) % 360) / 22.5) % 16];
}

export function placeLabel(place) {
  if (!place) return '';
  const bits = [place.name];
  if (place.admin2 && place.admin2 !== place.name) bits.push(place.admin2);
  if (place.admin1 && place.admin1 !== place.name) bits.push(place.admin1);
  if (place.country) bits.push(place.country);
  return [...new Set(bits.filter(Boolean))].join(' · ');
}

function numberText(value, digits = 1) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(digits) : '-';
}

function unitText(value) {
  return value && typeof value === 'object' ? value.unit || '' : '';
}

function valueNumber(value) {
  return value && typeof value === 'object' ? Number(value.value) : Number(value);
}

export function formatWeatherResult(result, language = result?.language || 'zh') {
  if (!result || !result.current) return '';
  const en = isEnglish(language);
  const place = result.place || {};
  const current = result.current;
  const lines = [];
  lines.push(`${placeLabel(place)}${en ? ' · ' : ' · '}${result.providerName || providerLabel(result.provider, language)}`);
  const temp = valueNumber(current.temperature);
  const feels = valueNumber(current.apparentTemperature);
  lines.push(
    `${en ? 'Now' : '当前'}: ${current.condition || '-'}，${numberText(temp)}${unitText(current.temperature) || '°C'}` +
    (Number.isFinite(feels) ? `${en ? ' (feels like ' : '（体感 '}${numberText(feels)}${unitText(current.apparentTemperature) || '°C'}${en ? ')' : '）'}` : '')
  );
  const bits = [];
  if (Number.isFinite(Number(current.humidity))) bits.push(`${en ? 'Humidity' : '湿度'} ${numberText(current.humidity, 0)}%`);
  const wind = valueNumber(current.windSpeed);
  if (Number.isFinite(wind)) {
    const direction = compassText(current.windCompass, language) || (Number.isFinite(Number(current.windDegree)) ? `${numberText(current.windDegree, 0)}°` : '');
    bits.push(`${en ? 'Wind' : '风'} ${direction} ${numberText(wind)}${unitText(current.windSpeed) || 'm/s'}`);
  }
  if (Number.isFinite(Number(current.precipitation?.value))) bits.push(`${en ? 'Precip' : '降水'} ${numberText(current.precipitation.value)}${unitText(current.precipitation) || 'mm'}`);
  if (Number.isFinite(Number(current.pressure?.value))) bits.push(`${en ? 'Pressure' : '气压'} ${numberText(current.pressure.value)}${unitText(current.pressure) || 'hPa'}`);
  if (bits.length) lines.push(bits.join(' · '));
  if (current.time) lines.push(`${en ? 'Observed' : '观测时间'}: ${String(current.time).replace('T', ' ').replace(/([+-]\d{2}:\d{2}|Z)$/, '')}`);
  if (Array.isArray(result.daily) && result.daily.length) {
    lines.push(en ? 'Forecast:' : '预报：');
    for (const day of result.daily) {
      const min = numberText(day.tempMin?.value);
      const max = numberText(day.tempMax?.value);
      const unit = unitText(day.tempMax) || '°C';
      const pop = Number.isFinite(Number(day.precipitationProbability))
        ? `${en ? ', precip ' : '，降水 '}${numberText(day.precipitationProbability, 0)}%`
        : '';
      const night = day.conditionNight ? `${en ? ' / ' : ' / '}${day.conditionNight}` : '';
      lines.push(`${day.date || '-'}：${day.condition || '-'}${night}，${min}~${max}${unit}${pop}`);
    }
  }
  if (result.attribution?.text) lines.push(`${en ? 'Data' : '数据来源'}: ${result.attribution.text}`);
  return lines.join('\n');
}
