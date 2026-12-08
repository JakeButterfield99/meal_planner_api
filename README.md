# Jake's Meal Planner API

This is a NestJS-based backend for planning meals, generating shopping lists, and sending daily reminders based on a weekly meal schedule.

It is the backend portion of my Meal Planner application, a home-brewed meal planning solution for my household.

This project is currently self-hosted on my home network.

React Project [HERE](https://github.com/JakeButterfield99/meal_planner)

## Features

- Builds a 'plan' per week to store meals and notes for each day
- Stores added meals to catalogue of lunches and dinners
- Sync with my Notion Database of recipes to pull the ingredients & steps for each meal
- Creates a shopping list based on ingredients for each meal of the week
- Syncs with AnyList (shared list provider)
- Notifications each evening at 8pm with the meal plan for the next day
- Supports 'alert' ingredients which will be highlighted in the nightly notification (for defrosting, prep, etc.)

## Technologies

- NestJS Backend
- REST API
- PostegreSQL database

## Alexa dinner endpoint

Set `ALEXA_API_KEY` to a secret bearer token without whitespace in the environment (see
`.env.example`). `GET /alexa/dinner` requires `Authorization: Bearer <token>`;
missing or invalid credentials receive HTTP 401. It returns the dinner for the
server's current local calendar date as `{ date, meal, description, planned }`.
If there is no dinner, `meal` and `description` are empty and `planned` is false.
The current data model has no description field, so `description` is always
empty. Set the server's `TZ` environment variable if its local timezone should
differ from the host default. Protect the endpoint with HTTPS when requests
leave a trusted host.

## License

This project is currently unlicensed and intended for personal or internal use.
