# Changelog

## 26.1.0

- Add a DSH Desktop adaptation layer without changing the original `lib/` core or the dsh-go registrations.
- Add the **Weather / 天气** entry to the DSH Desktop left sidebar and a responsive weather dashboard in the main area.
- Show current conditions, feels-like temperature, humidity, wind, gusts, precipitation, pressure and a three-day forecast.
- Support quick cities, city-name search, refresh, and latitude / longitude lookup. Share the selected city with `weather_query`.
- Localize the desktop page in Simplified Chinese and English, with accessible live status announcements and theme-token styling.
- Add a visual **Sources / 数据源** settings page: switch between Open-Meteo and QWeather, edit the API Host and JWT metadata, generate and copy an Ed25519 public key, save or replace an API key behind a masked input, test the connection, and clear stored QWeather credentials with confirmation.
- Add authenticated desktop adapter routes for those operations. API keys and JWT private keys stay in the credential service and are never returned to the interface or written to the state JSON.

## 1.0.1

- Initial local-weather package for dsh-go, with Open-Meteo and QWeather provider support and the `weather_query` tool.
