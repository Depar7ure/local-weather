# Changelog

## 26.1.0

- Add a DSH Desktop adaptation layer without changing the original `lib/` core or the dsh-go registrations.
- Add the **Weather / 天气** entry to the DSH Desktop left sidebar and a responsive weather dashboard in the main area.
- Show current conditions, feels-like temperature, humidity, wind, gusts, precipitation, pressure and a three-day forecast.
- Support quick cities, city-name search, refresh, and latitude / longitude lookup. Share the selected city with `weather_query`.
- Localize the desktop page in Simplified Chinese and English, with accessible live status announcements and theme-token styling.

## 1.0.1

- Initial local-weather package for dsh-go, with Open-Meteo and QWeather provider support and the `weather_query` tool.
