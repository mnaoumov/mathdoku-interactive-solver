/**
 * `npm run check:dependencies`: fail on any npm audit advisory and on any
 * warning a clean `npm ci` prints, such as an install script left undecided
 * in `allowScripts`. Exceptions with a reason and an expiry go in
 * `dependency-check-exceptions.json`.
 */
import { assertCleanDependencies } from '@mnaoumov/typescript-dev-toolkit/check-dependencies';

await assertCleanDependencies();
