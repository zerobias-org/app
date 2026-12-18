/**
 * Local-dev proxy for `ng serve` (development only; never part of a deployed build).
 *
 * A `localhost` browser can't share the platform's session cookie, so local dev authenticates
 * with an API key. This proxy forwards every `/api/*` request to the CI backend and injects the
 * `Authorization: APIKey <key>` header from `process.env.API_KEY` at serve time, so the key is never
 * committed or bundled.
 *
 *   export API_KEY='<your CI ZeroBias API key>'   # then: npm start
 */
const target = 'https://ci.zerobias.com';
const headers = { Authorization: `APIKey ${process.env.API_KEY ?? ''}` };

module.exports = {
  // Deployed, file-service links and images go through `session_init`, which sets the session cookie and redirects
  // to `next` (zerobias-angular-client's markdown viewer and file services wrap them). Local dev has no session, so
  // session_init answers 400: send the request straight to `next`, authenticated with the API key like the rest.
  '/api/session_init': {
    target,
    changeOrigin: true,
    secure: true,
    headers,
    rewrite: (path) => new URLSearchParams(path.split('?')[1] ?? '').get('next') ?? path,
  },
  '/api': {
    target,
    changeOrigin: true,
    secure: true,
    headers,
  },
};
