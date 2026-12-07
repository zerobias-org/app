/**
 * Local-dev proxy for `ng serve` (development only; never part of a deployed build).
 *
 * A `localhost` browser can't share the platform's session cookie, so local dev authenticates
 * with an API key. This proxy forwards every `/api/*` request to the CI backend — where the
 * physical (floor plan) test data is collected — and injects the `Authorization: APIKey <key>`
 * header from `process.env.API_KEY` at serve time, so the key is never committed or
 * bundled.
 *
 *   export API_KEY='<your CI ZeroBias API key>'   # then: npm start
 */
module.exports = {
  '/api': {
    target: 'https://ci.zerobias.com',
    changeOrigin: true,
    secure: true,
    headers: {
      Authorization: `APIKey ${process.env.API_KEY ?? ''}`,
    },
  },
};
