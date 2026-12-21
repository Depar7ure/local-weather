export class WeatherError extends Error {
  constructor(message, code = 'weather-error', details = {}) {
    super(message);
    this.name = 'WeatherError';
    this.code = code;
    this.status = details.status;
    this.detail = details.detail;
  }
}
