export interface UiRelease { ui: string; build?: string }
export type UiCheck = { status: 'current' | 'update'; release: UiRelease } | { status: 'unavailable' };

export async function checkUiRelease(current: UiRelease, url: string, fetcher: typeof fetch = fetch): Promise<UiCheck> {
    try {
        const target = new URL(url, window.location.href);
        target.searchParams.set('_version_check', String(Date.now()));
        const response = await fetcher(target.href, { cache: 'no-store', credentials: 'same-origin' });
        if (!response.ok) return { status: 'unavailable' };
        const release = await response.json() as UiRelease;
        if (typeof release.ui !== 'string' || !release.ui || (release.build !== undefined && typeof release.build !== 'string')) return { status: 'unavailable' };
        const changed = release.ui !== current.ui || (!!release.build && !!current.build && release.build !== current.build);
        return { status: changed ? 'update' : 'current', release };
    } catch { return { status: 'unavailable' }; }
}

export function watchUiRelease(current: UiRelease, url: string, onResult: (result: UiCheck) => void): () => void {
    let disposed = false;
    let pending = false;
    const check = async () => {
        if (disposed || pending) return;
        pending = true;
        try {
            const result = await checkUiRelease(current, url);
            if (!disposed) onResult(result);
        } finally { pending = false; }
    };
    const visible = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', check);
    window.addEventListener('pageshow', check);
    void check();
    return () => {
        disposed = true;
        document.removeEventListener('visibilitychange', visible);
        window.removeEventListener('online', check);
        window.removeEventListener('pageshow', check);
    };
}

// Explicit user action only. Never reload automatically, so a persistent
// version mismatch or offline launch cannot cause a reload loop.
export function reloadForUiUpdate(): void {
    const url = new URL(window.location.href);
    url.searchParams.set('_ui_update', String(Date.now()));
    window.location.replace(url.href);
}
