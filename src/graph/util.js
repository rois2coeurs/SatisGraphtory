import { decodeShareCode } from './codec';

export const spliceUtil = function (object, item) {
    if (object.indexOf(item) === -1) return;
    object.splice(object.indexOf(item), 1);
};

// Graph document encoded in the URL hash (a share link): null when there is
// no share code, otherwise { data } or, when it cannot be decoded, { error }.
export const loadSharedGraphFromHash = () => {
    if (!window.location.hash) return null;
    const hash = window.location.hash;
    const qIdx = hash.indexOf('?');
    const location = qIdx === -1 ? hash.slice(1) : hash.slice(1, qIdx);
    if (!location) return null;

    try {
        const data = decodeShareCode(location);
        if (!data || !data.graphData) throw new Error('missing graph data');
        return { data };
    } catch (error) {
        console.error('Failed to load shared graph from URL hash', error);
        return { error };
    }
};

// Drop the share code from the URL (keeping query params) once it has been
// handled, so a reload restores the autosaved copy instead of re-importing
// (or re-reporting a broken link).
export const clearShareHash = () => {
    const hash = window.location.hash;
    const qIdx = hash.indexOf('?');
    const params = qIdx === -1 ? '' : '#' + hash.slice(qIdx);
    const url = window.location.pathname + window.location.search + params;
    window.history.replaceState(null, '', url);
};

// key=value pairs found after any '?' or '&' in the whole URL (query string
// and hash), values left URL-encoded. Later keys win.
const readQueryParams = () => {
    const vars = {};
    window.location.href.replace(/[?&]+([^=&]+)=([^&]*)/gi, function (m, key, value) {
        vars[key] = value;
    });
    return vars;
};

export const rebuildQueryParams = () => {
    const vars = readQueryParams();
    if (Object.keys(vars).length) {
        return '?' + Object.keys(vars).map(k => k + '=' + vars[k]).join('&');
    }

    return '';
};

export const useExperimentalFeature = (featureName) => {
    const vars = readQueryParams();
    vars.useExperimentalFeatures = vars.useExperimentalFeatures || '';
    return (vars.useExperimentalFeatures || '').split(',').includes(featureName) || vars.useExperimentalFeatures === 'all';
};

export const round2 = (n) => Math.round(n * 100) / 100;
