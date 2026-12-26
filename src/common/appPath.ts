// Capture the deployment directory when the app first loads.
// All existing routes are either the directory itself or one level below it.
const appBasePath = new URL('.', document.baseURI).pathname;

/**
 * Builds a router path relative to the app's deployment directory.
 * @param page - Route name without a leading slash (empty for the home page).
 */
export function appPath(page = ''): string {
    return appBasePath + page;
}
