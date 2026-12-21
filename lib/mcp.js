// MCP-ready contract. This module defines the tool names and handlers that an
// MCP stdio/HTTP transport can expose later; it intentionally starts no server
// and has no dependency on an MCP SDK.

export const WEATHER_MCP_TOOLS = Object.freeze([
  {
    name: 'weather_get',
    description: 'Get current weather and a daily forecast for a city or coordinates. Uses the configured provider (Open-Meteo by default, or QWeather).',
    inputSchema: {
      type: 'object',
      properties: {
        location: { type: 'string', description: 'City name. Omit when latitude and longitude are supplied.' },
        latitude: { type: 'number', minimum: -90, maximum: 90 },
        longitude: { type: 'number', minimum: -180, maximum: 180 },
        provider: { type: 'string', enum: ['open-meteo', 'qweather'], description: 'Optional provider override.' },
        days: { type: 'integer', minimum: 1, maximum: 7, description: 'Daily forecast length, default 3.' },
        language: { type: 'string', enum: ['zh', 'en'], description: 'Output language, default zh.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'weather_search_locations',
    description: 'Search cities or places for a name and return coordinates and timezone.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'City or place name.' },
        provider: { type: 'string', enum: ['open-meteo', 'qweather'], description: 'Optional provider override.' },
        language: { type: 'string', enum: ['zh', 'en'] },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'weather_status',
    description: 'Read the active provider, selected location and whether QWeather credentials are configured. Never returns secret values.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
]);

export function createWeatherMcpHandlers(service) {
  return {
    weather_get: async (args = {}) => service.getWeather(args),
    weather_search_locations: async (args = {}) => service.searchPlaces(args.query, {
      provider: args.provider,
      language: args.language,
    }),
    weather_status: async () => service.status(),
  };
}
